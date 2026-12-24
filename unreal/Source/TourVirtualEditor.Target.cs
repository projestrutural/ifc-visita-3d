using UnrealBuildTool;

public class TourVirtualEditorTarget : TargetRules
{
	public TourVirtualEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("TourVirtual");
	}
}
