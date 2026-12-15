#include "OldCity.h"
#include "CityMesh.h"
#include "ProceduralMeshComponent.h"
#include "Camera/CameraComponent.h"
#include "Components/BoxComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/PlayerStart.h"
#include "GameFramework/SpringArmComponent.h"
#include "InputCoreTypes.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "DrawDebugHelpers.h"

namespace
{
    const FVector Start(77673.,185788.,85.);
    const FRotator Heading(0.,-2.46,0.);
    constexpr double CellSize=22000.;
    FVector Point(const TArray<TSharedPtr<FJsonValue>>& A)
    {
        return A.Num()>=2?FVector(A[0]->AsNumber(),A[1]->AsNumber(),85):FVector::ZeroVector;
    }
    FString ProgressPath()
    {
        return FPaths::Combine(FPaths::ProjectSavedDir(),TEXT("BeijingStory-v1.json"));
    }
}

AOldCityMode::AOldCityMode()
{
    DefaultPawnClass=ACityDriver::StaticClass();
    HUDClass=ACityHUD::StaticClass();
}

AActor* AOldCityMode::ChoosePlayerStart_Implementation(AController* Player)
{
    return GetWorld()->SpawnActor<APlayerStart>(Start,Heading);
}

ACityDriver::ACityDriver()
{
    PrimaryActorTick.bCanEverTick=true;
    Chassis=CreateDefaultSubobject<UBoxComponent>(TEXT("Chassis"));
    SetRootComponent(Chassis);
    Chassis->SetBoxExtent(FVector(225,97,72));
    Chassis->SetCollisionProfileName(TEXT("PhysicsActor"));
    Chassis->SetEnableGravity(false);
    Chassis->BodyInstance.bLockXRotation=true;
    Chassis->BodyInstance.bLockYRotation=true;
    Chassis->BodyInstance.bLockZTranslation=true;
    Chassis->BodyInstance.bUseCCD=true;
    BodyMesh=CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Car"));
    BodyMesh->SetupAttachment(Chassis);
    BodyMesh->SetRelativeLocation(FVector(0,0,-80));
    BodyMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Arm=CreateDefaultSubobject<USpringArmComponent>(TEXT("Follow"));
    Arm->SetupAttachment(Chassis);
    Arm->TargetArmLength=690;
    Arm->TargetOffset=FVector(0,0,92);
    Arm->SetRelativeRotation(FRotator(-10,0,0));
    Arm->bEnableCameraLag=true;
    Arm->CameraLagSpeed=14;
    auto* Camera=CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
    Camera->SetupAttachment(Arm,USpringArmComponent::SocketName);
    Camera->FieldOfView=81;
}

void ACityDriver::BeginPlay()
{
    Super::BeginPlay();
    FString Text;
    TSharedPtr<FJsonObject> Manifest;
    if(!CityMesh::Load(BodyMesh,TEXT("player"),false) ||
       !FFileHelper::LoadFileToString(Text,*CityMesh::DataPath(TEXT("manifest.json"))) ||
       !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Manifest) ||
       !Manifest.IsValid() || Manifest->GetNumberField(TEXT("tileMetres"))!=220)
    {
        Warning=TEXT("Missing city data. Run npm run city."); return;
    }
    for(const auto& V:Manifest->GetArrayField(TEXT("route"))) Route.Add(Point(V->AsArray()));
    if(!FFileHelper::LoadFileToString(Text,*CityMesh::DataPath(TEXT("story.json"))) ||
       !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Story)||Story.IsEmpty())
    {
        Warning=TEXT("Missing story data.");return;
    }
    auto* Sun=GetWorld()->SpawnActor<ADirectionalLight>(FVector::ZeroVector,FRotator(-52,-35,0));
    if(Sun)
    {
        auto* Light=CastChecked<UDirectionalLightComponent>(Sun->GetLightComponent());
        Light->SetMobility(EComponentMobility::Movable);
        Light->SetAtmosphereSunLight(true);
        Light->SetIntensity(5.f);
    }
    AActor* Sky=GetWorld()->SpawnActor<AActor>();
    if(Sky)
    {
        auto* Atmosphere=NewObject<USkyAtmosphereComponent>(Sky);
        Sky->SetRootComponent(Atmosphere);
        Atmosphere->RegisterComponent();
    }
    // The flat datum is a visual surface. The chassis uses planar Chaos motion.
    auto* Ground=NewObject<UProceduralMeshComponent>(this);
    Ground->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Ground->RegisterComponent();
    Ground->SetWorldLocation(FVector::ZeroVector);
    TArray<FVector> P={FVector(-540000,-530000,0),FVector(-540000,530000,0),
                      FVector(540000,530000,0),FVector(540000,-530000,0)};
    TArray<FVector2D> Empty;
    Ground->CreateMeshSection_LinearColor(0,P,TArray<int32>{0,1,2,0,2,3},
        TArray<FVector>{FVector::UpVector,FVector::UpVector,FVector::UpVector,FVector::UpVector},
        Empty,Empty,Empty,Empty,TArray<FLinearColor>(),TArray<FProcMeshTangent>(),false,false);
    int32 StartNode=0;
    FVector Spawn=Start;
    FRotator Orientation=Heading;
    TSharedPtr<FJsonObject> Save;
    if(FFileHelper::LoadFileToString(Text,*ProgressPath())&&
       FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Save)&&Save.IsValid())
    {
        const auto Index=Save->GetIntegerField(TEXT("step"));
        if(Story.IsValidIndex(Index))
        {
            StartNode=Index;Spawn=Point(Save->GetArrayField(TEXT("location")));
            Orientation.Yaw=Save->GetNumberField(TEXT("yaw"));
        }
    }
    SetActorLocationAndRotation(Spawn,Orientation,false,nullptr,ETeleportType::TeleportPhysics);
    RefreshTiles();
    Chassis->SetSimulatePhysics(true);
    Chassis->SetMassOverrideInKg(NAME_None,1500,true);
    Chassis->SetAngularDamping(5.f);
    bReady=true;
    SetStep(StartNode);
}

void ACityDriver::RefreshTiles()
{
    const FVector Here=GetActorLocation();
    const FIntPoint Cell(FMath::FloorToInt(Here.X/CellSize),FMath::FloorToInt(Here.Y/CellSize));
    if(Cell==LoadedAt)return;
    LoadedAt=Cell;
    for(auto It=Tiles.CreateIterator();It;++It)
    {
        if(FMath::Abs(It.Key().X-Cell.X)>1||FMath::Abs(It.Key().Y-Cell.Y)>1)
        {
            It.Value()->DestroyComponent(); It.RemoveCurrent();
        }
    }
    for(int32 U=-1;U<=1;++U)for(int32 V=-1;V<=1;++V)
    {
        const FIntPoint Key=Cell+FIntPoint(U,V);
        if(Tiles.Contains(Key))continue;
        auto* Tile=NewObject<UProceduralMeshComponent>(this);
        Tile->SetCollisionProfileName(TEXT("BlockAll"));
        Tile->bUseComplexAsSimpleCollision=true;
        Tile->RegisterComponent();
        Tile->SetWorldLocation(FVector::ZeroVector);
        if(CityMesh::Load(Tile,FString::Printf(TEXT("t_%d_%d"),Key.X,Key.Y),true))
            Tiles.Add(Key,Tile);
        else Tile->DestroyComponent();
    }
}

TSharedPtr<FJsonObject> ACityDriver::Step() const
{
    return Story[Current]->AsObject();
}
FVector ACityDriver::Goal() const {return Point(Step()->GetArrayField(TEXT("position")));}
bool ACityDriver::CanInteract() const
{
    return (Goal().IsNearlyZero()||FVector::Dist2D(GetActorLocation(),Goal())<1200.)&&
           Chassis->GetPhysicsLinearVelocity().Size2D()<120.;
}

void ACityDriver::SaveProgress() const
{
    const FVector Here=GetActorLocation();
    const FString S=FString::Printf(TEXT("{\"step\":%d,\"location\":[%.2f,%.2f],\"yaw\":%.3f}"),
        Current,Here.X,Here.Y,GetActorRotation().Yaw);
    FFileHelper::SaveStringToFile(S,*ProgressPath(),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

void ACityDriver::SetStep(int32 Id)
{
    if(!Story.IsValidIndex(Id))return;
    Current=Id;
    Warning.Reset();Trip.Reset();Leg=0;Cruise=0;
    for(const auto& V:Step()->GetArrayField(TEXT("travel")))Trip.Add(Point(V->AsArray()));
    bTalking=Trip.IsEmpty()&&CanInteract()&&!Step()->GetArrayField(TEXT("choices")).IsEmpty();
    SaveProgress();
}
void ACityDriver::Choose(int32 Index)
{
    const auto& Options=Step()->GetArrayField(TEXT("choices"));
    if(!Options.IsValidIndex(Index))return;
    auto Option=Options[Index]->AsObject();
    FString Retry;
    if(Option->TryGetStringField(TEXT("retry"),Retry)&&!Retry.IsEmpty()){Warning=Retry;return;}
    SetStep(Option->GetIntegerField(TEXT("next")));
}
void ACityDriver::RestoreCar()
{
    Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
    Chassis->SetPhysicsAngularVelocityInDegrees(FVector::ZeroVector);
    SetActorLocationAndRotation(Start,Heading,false,nullptr,ETeleportType::TeleportPhysics);
    SetStep(0);
}
void ACityDriver::Tick(float Dt)
{
    Super::Tick(Dt);
    if(!bReady)return;
    APlayerController* PC=Cast<APlayerController>(GetController());
    if(!PC)return;
    RefreshTiles();
    if(PC->WasInputKeyJustPressed(EKeys::Home)&&PC->IsInputKeyDown(EKeys::LeftShift)){RestoreCar();return;}
    if(!Trip.IsEmpty())
    {
        Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
        Cruise=FMath::Min(1200.f,Cruise+Dt*435.f);
        FVector Pos=GetActorLocation();
        if(Leg==0&&FVector::Dist2D(Pos,Trip[0])>1000.)Pos=Trip[0];
        while(Leg<Trip.Num()&&FVector::Dist2D(Pos,Trip[Leg])<20.)++Leg;
        if(Leg>=Trip.Num()){Choose(0);return;}
        const FVector D=Trip[Leg]-Pos;
        SetActorLocationAndRotation(Pos+D.GetClampedToMaxSize(Cruise*Dt),D.Rotation(),false,nullptr,ETeleportType::TeleportPhysics);
        return;
    }
    if(bTalking)
    {
        Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
        if(PC->WasInputKeyJustPressed(EKeys::One)||PC->WasInputKeyJustPressed(EKeys::Enter))Choose(0);
        else if(PC->WasInputKeyJustPressed(EKeys::Two))Choose(1);
        else if(PC->WasInputKeyJustPressed(EKeys::Three))Choose(2);
        else if(PC->WasInputKeyJustPressed(EKeys::BackSpace))bTalking=false;
        return;
    }
    if(PC->WasInputKeyJustPressed(EKeys::E)&&CanInteract()&&!Step()->GetArrayField(TEXT("choices")).IsEmpty())
    {
        bTalking=true;return;
    }
    if(!Goal().IsNearlyZero())DrawDebugLine(GetWorld(),Goal(),Goal()+FVector(0,0,500),FColor::Orange,false,0,0,8.f);
    if(Step()->GetStringField(TEXT("step"))==TEXT("receipt"))
        for(int32 I=1;I<Route.Num();++I)DrawDebugLine(GetWorld(),Route[I-1],Route[I],FColor::Cyan,false,0,0,5.f);
    const FVector Velocity=Chassis->GetPhysicsLinearVelocity();
    const FVector Forward=GetActorForwardVector(),Right=GetActorRightVector();
    const double Speed=FVector::DotProduct(Velocity,Forward);
    const double Gas=int32(PC->IsInputKeyDown(EKeys::W))-int32(PC->IsInputKeyDown(EKeys::S));
    const double Steer=int32(PC->IsInputKeyDown(EKeys::D))-int32(PC->IsInputKeyDown(EKeys::A));
    const bool Braking=PC->IsInputKeyDown(EKeys::SpaceBar);
    const double Drive=Braking?-Speed*8.:Gas*620.-Speed*(Gas==0.?1.1:.29);
    Chassis->AddForce(Forward*Drive-Right*(FVector::DotProduct(Velocity,Right)*7.),NAME_None,true);
    Chassis->SetPhysicsAngularVelocityInDegrees(FVector(0,0,Steer*FMath::Clamp(Speed*.14,-86.,86.)));
}
FString ACityDriver::Status() const
{
    if(!bReady)return Warning;
    const int32 Kmh=FMath::RoundToInt(Chassis->GetPhysicsLinearVelocity().Size2D()*.036);
    return FString::Printf(TEXT("%s    %s    %d km/h"),*Step()->GetStringField(TEXT("chapter")),
        *Step()->GetStringField(TEXT("title")),Kmh);
}
FString ACityDriver::Prompt() const
{
    if(!bReady)return FString();
    if(!Trip.IsEmpty())return TEXT("周野驾驶中");
    if(!bTalking)
    {
        if(CanInteract()&&!Step()->GetArrayField(TEXT("choices")).IsEmpty())return TEXT("E 互动");
        if(Goal().IsNearlyZero())return TEXT("WASD 驾驶     Space 刹车");
        return FString::Printf(TEXT("目标 %.0f m   方位 %+.0f°   停车后按 E"),
            FVector::Dist2D(Goal(),GetActorLocation())/100.,
            FRotator::NormalizeAxis((Goal()-GetActorLocation()).Rotation().Yaw-GetActorRotation().Yaw));
    }
    FString S=Step()->GetStringField(TEXT("speaker"));
    for(const auto& Row:Step()->GetArrayField(TEXT("lines")))S+=TEXT("\n")+Row->AsString();
    int32 I=0;
    for(const auto& C:Step()->GetArrayField(TEXT("choices")))
        S+=FString::Printf(TEXT("\n%d   %s"),++I,*C->AsObject()->GetStringField(TEXT("text")));
    if(!Warning.IsEmpty())S+=TEXT("\n")+Warning;
    return S;
}
void ACityHUD::DrawHUD()
{
    Super::DrawHUD();
    const auto* Car=Cast<ACityDriver>(GetOwningPawn());
    if(!Car||!Canvas)return;
    DrawRect(FLinearColor(0.025f,0.03f,0.04f,.82f),20,20,FMath::Min(850.f,Canvas->SizeX-40.f),47);
    DrawText(Car->Status(),FLinearColor::White,34,33,GEngine->GetMediumFont(),1.22f);
    TArray<FString> Lines;
    Car->Prompt().ParseIntoArrayLines(Lines);
    const float Top=Canvas->SizeY-46.f-Lines.Num()*26.f;
    DrawRect(FLinearColor(.018f,.025f,.03f,.86f),20,Top-12,Canvas->SizeX-40.f,Lines.Num()*26.f+24);
    for(int32 I=0;I<Lines.Num();++I)
        DrawText(Lines[I],FLinearColor::White,34,Top+26*I,GEngine->GetMediumFont(),1.15f);
}
