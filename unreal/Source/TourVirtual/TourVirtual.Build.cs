using UnrealBuildTool;

public class TourVirtual : ModuleRules
{
	public TourVirtual(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore" });
		PrivateDependencyModuleNames.AddRange(new[] { "ProceduralMeshComponent", "Json", "ImageWrapper" });
	}
}
