using UnrealBuildTool;

public class Beijing : ModuleRules
{
    public Beijing(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new string[] {
            "Core", "CoreUObject", "Engine", "InputCore", "Json", "PhysicsCore", "ProceduralMeshComponent"
        });
    }
}
