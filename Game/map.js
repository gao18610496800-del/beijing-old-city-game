import { clipsParkedVehicle } from './parking.js';

export const world = window.BEIJING_DATA;
const CELL = 120;
const roadGrid = new Map();
const localDrive = new Map();
const buildingGrid = new Map();
const waterGrid = new Map();
const greenGrid = new Map();
const graph = new Map();
const nodes = new Map();
const rules = new Map();

export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function inside(x, z, ring) {
  let found = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) found = !found;
  }
  return found;
}

function cells(grid, item, minX, minZ, maxX, maxZ) {
  for (let x = Math.floor(minX / CELL); x <= Math.floor(maxX / CELL); x++) {
    for (let z = Math.floor(minZ / CELL); z <= Math.floor(maxZ / CELL); z++) {
      const key = x + ',' + z;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(item);
    }
  }
}

function locate(grid, x, z) {
  return grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || [];
}

function bounds(ring) {
  return [
    Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])),
    Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))
  ];
}

export function prepareWorld() {
  for (const road of world.roads) {
    const [way, kind, name, width, direction, mode, points, ids, layer] = road;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], from = ids[i - 1], to = ids[i];
      const length = distance(a, b);
      if (length < 0.05 || !mode) continue;
      const edge = { way, kind, name, width, mode, layer, length, direction, a, b, from, to };
      nodes.set(from, a);
      nodes.set(to, b);
      if (!graph.has(from)) graph.set(from, []);
      if (!graph.has(to)) graph.set(to, []);
      graph.get(from).push({ edge, to, reverse: false });
      graph.get(to).push({ edge, to: from, reverse: true });
      const [x, z, xx, zz] = bounds([a, b]);
      cells(roadGrid, edge, x - 100, z - 100, xx + 100, zz + 100);
    }
  }
  for (const row of world.buildings) {
    if (row[5] < 3) cells(buildingGrid, row, ...bounds(row[6][0]));
  }
  for (const [kind, rings] of world.surface) {
    if (kind === 'water') cells(waterGrid, rings, ...bounds(rings[0]));
    if (kind === 'green') cells(greenGrid,rings,...bounds(rings[0]));
  }
  for (const row of world.restrictions) {
    const key = row[0] + ',' + row[1];
    if (!rules.has(key)) rules.set(key, []);
    rules.get(key).push(row);
  }
}

export function buildingAt(x, z) {
  return locate(buildingGrid, x, z).find(row => inside(x, z, row[6][0]) &&
    !row[6].slice(1).some(ring => inside(x, z, ring))) || null;
}

export function nearestRoad(x, z, mode, includeBelow = false) {
  let best = null;
  for (const edge of locate(roadGrid, x, z)) {
    if (!(edge.mode & mode) || (edge.layer < 0 && !includeBelow)) continue;
    const [ax, az] = edge.a;
    const dx = edge.b[0] - ax, dz = edge.b[1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (edge.length ** 2)));
    const point = [ax + t * dx, az + t * dz];
    const d = Math.hypot(point[0] - x, point[1] - z);
    if (!best || best.d > d) best = { point, d, edge, t };
  }
  return best;
}

export function nearbyEdges(x,z) { return locate(roadGrid,x,z); }
export function streetWalkable(x,z,cross=false,shoulder=null) {
  const cell=Math.floor(x/CELL)+','+Math.floor(z/CELL);
  if(!localDrive.has(cell))localDrive.set(cell,nearbyEdges(x,z).filter(e=>(e.mode&1)&&e.layer===0));
  if(!cross && localDrive.get(cell).some(e=>{
    if(Math.abs(x-e.a[0])>e.length+e.width+5||Math.abs(z-e.a[1])>e.length+e.width+5)return false;
    const gap=clearance(x,z,e);
    if(gap<.7)return true;
    if(!shoulder||e.way===shoulder.edge.way||gap>5)return false;
    // An inferred sidewalk must not run down the middle of a divided street.
    return Math.abs((e.b[0]-e.a[0])*shoulder.dx+(e.b[1]-e.a[1])*shoulder.dz)>.9*e.length;
  }))return false;
  return !onIsland(x,z,.39)&&!clipsParkedVehicle(x,z,2)&&inside(x,z,world.extent)&&
    !buildingAt(x,z)&&!locate(waterGrid,x,z).some(rings=>inside(x,z,rings[0]));
}

export function streetEdges(x,z,radius) {
  const found=new Set();
  for(let i=Math.floor((x-radius)/CELL);i<=Math.floor((x+radius)/CELL);i++)
    for(let j=Math.floor((z-radius)/CELL);j<=Math.floor((z+radius)/CELL);j++)
      for(const e of roadGrid.get(i+','+j)||[])found.add(e);
  return [...found].filter(e=>e.layer===0&&clearance(x,z,e)<radius);
}

export function throughRoad(edge,reverse) {
  const node=reverse?edge.from:edge.to;
  const restrictions=rules.get(edge.way+','+node)||[];
  const dx=(edge.b[0]-edge.a[0])*(reverse?-1:1)/edge.length;
  const dz=(edge.b[1]-edge.a[1])*(reverse?-1:1)/edge.length;
  let best=null,score=-Infinity;
  for(const next of graph.get(node)||[]) {
    const n=next.edge;
    if(n===edge||n.layer!==0||n.width<5.8||!legal(n,next.reverse,1))continue;
    if(restrictions.some(r=>r[3]?r[2]!==n.way:r[2]===n.way))continue;
    const dot=((n.b[0]-n.a[0])*dx+(n.b[1]-n.a[1])*dz)*(next.reverse?-1:1)/n.length;
    if(dot<.72)continue;
    const rank=dot+(n.way===edge.way?.35:n.name&&n.name===edge.name?.14:0);
    if(rank>score){score=rank;best=next;}
  }
  return best;
}

// Clearance to the union of road ribbons. The nearest centreline can belong
// to a narrow parallel lane while the wider road still covers the vehicle.
export function clearance(x,z,edge) {
  const dx=edge.b[0]-edge.a[0], dz=edge.b[1]-edge.a[1];
  const u=x-edge.a[0], v=z-edge.a[1];
  const t=Math.max(0,Math.min(1,(dx*u+dz*v)/(edge.length*edge.length)));
  return Math.hypot(u-t*dx,v-t*dz)-edge.width*.5;
}

export const hedges=[
  [[1410,1514],[1414,1632],1.7,.94],[[1414.1,1632],[1417.6,1716],2,.92],
  [[1396.1,1639],[1398.3,1744],3.45,.86],[[1430.2,1648],[1435.2,1723],2.1,.89],
  [[1065,1840.3],[1123,1838],1.08,.72],[[1143,1836.3],[1201,1834],1.08,.72]
];
const islands=hedges.concat([
  [[1395,1502],[1398.5,1604],2.05],[[1398.5,1604],[1400.5,1634],2.05],
  [[1426.8,1551],[1430.5,1667],2.05]
]).map(([a,b,width])=>({a,b,width,length:distance(a,b)}));
export function onIsland(x,z,pad) {
  return x>1060 && x<1440 && z>1495 && z<1846 &&
    islands.some(edge=>clearance(x,z,edge)<pad);
}

export function passable(x, z, mode,vehiclePhysics=false) {
  if (!inside(x, z, world.extent) || (!vehiclePhysics&&clipsParkedVehicle(x,z,mode))) return false;
  const road = nearestRoad(x, z, mode, true);
  if (mode === 1) {
    if (!road || (road.edge.layer===0 && (buildingAt(x,z)||onIsland(x,z,.89)))) return false;
    if(road.d<=road.edge.width*.5+1.1 || nearbyEdges(x,z).some(edge=>
      (edge.mode&1) && edge.layer===road.edge.layer && clearance(x,z,edge)<=1.1))return true;
    // Open frontage behind a kerb is reachable. Keep water, planting and
    // the hand-built median and parked-car collisions intact.
    if(road.edge.layer!==0||road.d>road.edge.width*.5+16)return false;
    const covers=rings=>inside(x,z,rings[0])&&!rings.slice(1).some(r=>inside(x,z,r));
    return !locate(waterGrid,x,z).some(covers)&&!locate(greenGrid,x,z).some(covers);
  }
  return !buildingAt(x, z) && (road?.edge.layer > 0 ||
    !locate(waterGrid, x, z).some(rings => inside(x, z, rings[0]) &&
      !rings.slice(1).some(ring => inside(x, z, ring))));
}

class Heap {
  items = [];
  push(entry) {
    let i = this.items.length;
    this.items.push(entry);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].rank <= entry.rank) break;
      this.items[i] = this.items[p];
      i = p;
    }
    this.items[i] = entry;
  }
  pop() {
    const top = this.items[0], last = this.items.pop();
    if (!this.items.length) return top;
    let i = 0;
    while (i * 2 + 1 < this.items.length) {
      let c = i * 2 + 1;
      if (c + 1 < this.items.length && this.items[c + 1].rank < this.items[c].rank) c++;
      if (last.rank <= this.items[c].rank) break;
      this.items[i] = this.items[c];
      i = c;
    }
    this.items[i] = last;
    return top;
  }
}

function legal(edge, reverse, mode) {
  return Boolean(edge.mode & mode) &&
    (mode !== 1 || edge.direction !== (reverse ? 1 : -1));
}

export function getRoute(start, end, mode) {
  const a = nearestRoad(...start, mode, true);
  const b = nearestRoad(...end, mode, true);
  if (!a || !b || a.d > 95 || b.d > 95) return [];
  if (a.edge === b.edge && legal(a.edge, a.t > b.t, mode)) return [a.point, b.point];
  const startOptions = [
    [a.edge.to, false, (1 - a.t) * a.edge.length],
    [a.edge.from, true, a.t * a.edge.length]
  ];
  const endOptions = new Map();
  if (legal(b.edge, false, mode)) endOptions.set(b.edge.from, b.t * b.edge.length);
  if (legal(b.edge, true, mode)) endOptions.set(b.edge.to, (1 - b.t) * b.edge.length);
  const heap = new Heap(), seen = new Map();
  let arrival, best = Infinity;
  const update = (node, way, cost, previous) => {
    const key = node + ',' + way;
    if ((seen.get(key) ?? Infinity) <= cost) return;
    seen.set(key, cost);
    heap.push({ node, way, cost, rank: cost + distance(nodes.get(node), b.point), key, previous });
  };
  for (const [node, reverse, cost] of startOptions) {
    if (legal(a.edge, reverse, mode)) update(node, a.edge.way, cost, null);
  }
  while (heap.items.length) {
    const item = heap.pop();
    if (item.rank >= best) break;
    if (seen.get(item.key) !== item.cost) continue;
    const forbidden = mode === 1 ? rules.get(item.way + ',' + item.node) || [] : [];
    const allowed = way => !forbidden.some(row => row[3] ? row[2] !== way : row[2] === way);
    if (endOptions.has(item.node) && allowed(b.edge.way)) {
      best = item.cost + endOptions.get(item.node);
      arrival = item;
    }
    for (const step of graph.get(item.node) || []) {
      if (!legal(step.edge, step.reverse, mode) || !allowed(step.edge.way)) continue;
      const target = nodes.get(step.to);
      if (!inside(...target, world.extent)) continue;
      update(step.to, step.edge.way, item.cost + step.edge.length, item);
    }
  }
  if (!arrival) return [];
  const route = [];
  for (let p = arrival; p; p = p.previous) route.push(nodes.get(p.node));
  return [a.point, ...route.reverse(), b.point];
}

export function geo(lon, lat) {
  const [lon0, lat0] = world.origin, [sx, sz] = world.scale;
  return [(lon - lon0) * sx, (lat0 - lat) * sz];
}
