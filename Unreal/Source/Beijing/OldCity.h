#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/HUD.h"
#include "Dom/JsonObject.h"
#include "OldCity.generated.h"

class UBoxComponent;
class UProceduralMeshComponent;
class USpringArmComponent;

UCLASS()
class BEIJING_API AOldCityMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AOldCityMode();
    virtual AActor* ChoosePlayerStart_Implementation(AController* Player) override;
};

UCLASS()
class BEIJING_API ACityDriver : public APawn
{
    GENERATED_BODY()
public:
    ACityDriver();
    virtual void BeginPlay() override;
    virtual void Tick(float Dt) override;
    FString Prompt() const;
    FString Status() const;
private:
    UPROPERTY() TObjectPtr<UBoxComponent> Chassis;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> BodyMesh;
    UPROPERTY() TObjectPtr<USpringArmComponent> Arm;
    UPROPERTY() TMap<FIntPoint,TObjectPtr<UProceduralMeshComponent>> Tiles;
    TArray<TSharedPtr<FJsonValue>> Story;
    TArray<FVector> Route;
    TArray<FVector> Trip;
    FIntPoint LoadedAt = FIntPoint(MAX_int32,MAX_int32);
    int32 Current = 0;
    int32 Leg = 0;
    float Cruise = 0.f;
    bool bTalking = false;
    bool bReady = false;
    FString Warning;
    void RefreshTiles();
    void RestoreCar();
    void SetStep(int32 Id);
    void Choose(int32 Index);
    bool CanInteract() const;
    void SaveProgress() const;
    TSharedPtr<FJsonObject> Step() const;
    FVector Goal() const;
};

UCLASS()
class BEIJING_API ACityHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
};
