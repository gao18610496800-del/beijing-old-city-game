#include "CityMesh.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "CityReader.h"

FString CityMesh::DataPath(const FString& File)
{
    return FPaths::Combine(FPaths::ProjectContentDir(),TEXT("CityData"), File);
}

bool CityMesh::Load(UProceduralMeshComponent* Target, const FString& Name, bool bStaticCity)
{
    TArray<uint8> Data;
    if (!FFileHelper::LoadFileToArray(Data,*DataPath(Name+TEXT(".bjc")))) return false;
    static const FColor Palette[]={
        FColor(173,166,151),FColor(135,131,120),FColor(87,109,113),FColor(98,98,95),
        FColor(70,73,78),FColor(163,158,146),FColor(231,230,208),FColor(234,184,72),
        FColor(74,111,134),FColor(34,51,63),FColor(198,208,211),FColor(212,46,39),FColor(42,42,43)
    };
    UMaterialInterface* Base=LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    int32 Section=0;
    return BeijingData::Read(Data.GetData(), Data.Num(), [&](const BeijingData::Section& Mesh)
    {
        const int32 Kind=static_cast<int32>(Mesh.Material);
        const int32 Count=static_cast<int32>(Mesh.Count);
        TArray<FVector> Points,Normals;
        TArray<int32> Indices;
        TArray<FVector2D> UV;
        Points.Reserve(Count);Normals.Reserve(Count);UV.Reserve(Count);Indices.Reserve(Count);
        for(int32 I=0;I<Count;++I)
        {
            Points.Emplace(Mesh.At(I,0),Mesh.At(I,1),Mesh.At(I,2));
            UV.Emplace(Mesh.At(I,3),Mesh.At(I,4));
            Indices.Add(I);
            if(I%3==2)
            {
                const FVector N=FVector::CrossProduct(Points[I]-Points[I-2],Points[I-1]-Points[I-2]).GetSafeNormal();
                Normals.Add(N);Normals.Add(N);Normals.Add(N);
            }
        }
        TArray<FVector2D> Empty;
        Target->CreateMeshSection_LinearColor(Section,Points,Indices,Normals,UV,Empty,Empty,Empty,
            TArray<FLinearColor>(),TArray<FProcMeshTangent>(),bStaticCity && Kind<4,false);
        if(Base)
        {
            UMaterialInstanceDynamic* Material=UMaterialInstanceDynamic::Create(Base,Target);
            Material->SetVectorParameterValue(TEXT("Color"),FLinearColor::FromSRGBColor(Palette[Kind]));
            Target->SetMaterial(Section,Material);
        }
        ++Section;
    });
}
