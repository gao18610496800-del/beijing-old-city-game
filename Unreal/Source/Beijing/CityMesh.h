#pragma once
#include "CoreMinimal.h"

class UProceduralMeshComponent;
namespace CityMesh {
    bool Load(UProceduralMeshComponent* Target, const FString& Name, bool bStaticCity);
    FString DataPath(const FString& File);
}
