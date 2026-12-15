#include "../Unreal/Source/Beijing/CityReader.h"
#include <cassert>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <vector>

int main(int argc,char** argv){
    assert(argc==2);
    std::size_t Tiles=0,Triangles=0,CarFaces=0;
    for(auto const& Entry:std::filesystem::directory_iterator(argv[1])){
        if(Entry.path().extension()!=".bjc")continue;
        std::ifstream Input(Entry.path(),std::ios::binary);
        std::vector<std::uint8_t> Data(Entry.file_size());
        Input.read(reinterpret_cast<char*>(Data.data()),static_cast<std::streamsize>(Data.size()));
        assert(Input);
        const bool Car=Entry.path().stem()=="player";
        if(!Car)++Tiles;
        auto Collect=[&](const BeijingData::Section& S){
            assert((S.Material>=8)==Car);
            (Car?CarFaces:Triangles)+=S.Count/3;
        };
        assert(BeijingData::Read(Data.data(),Data.size(),Collect));
        auto Ignore=[](const BeijingData::Section&){};
        assert(!BeijingData::Read(Data.data(),Data.size()-1,Ignore));
        Data[0]=0;
        assert(!BeijingData::Read(Data.data(),Data.size(),Ignore));
    }
    assert(Tiles==1687&&Triangles==2578136&&CarFaces==213347);
    std::cout<<"PASS shared UE data reader: "<<Tiles<<" tiles, "<<Triangles<<" city triangles, "<<CarFaces<<" vehicle triangles, corruption rejected\n";
}
