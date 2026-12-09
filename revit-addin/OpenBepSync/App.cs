using System.Reflection;
using Autodesk.Revit.UI;

namespace OpenBepSync
{
    /// <summary>Adds an OpenBEP tab with seven buttons: Sync parameters, Build family library, Clean up families, Replace materials, Create views, Set up project and Export snapshot.</summary>
    public class App : IExternalApplication
    {
        public Result OnStartup(UIControlledApplication app)
        {
            const string tab = "OpenBEP";
            try { app.CreateRibbonTab(tab); } catch { /* tab already exists */ }
            var panel = app.CreateRibbonPanel(tab, "Parameters");
            var btn = new PushButtonData("OpenBepSync", "Sync\nparameters", Assembly.GetExecutingAssembly().Location, typeof(SyncCommand).FullName)
            {
                ToolTip = "Make this model's shared parameters match the OpenBEP binding list exported from the BEP Builder. Shows what will change before changing anything."
            };
            panel.AddItem(btn);
            var lib = app.CreateRibbonPanel(tab, "Library");
            lib.AddItem(new PushButtonData("OpenBepLibrary", "Build family\nlibrary", Assembly.GetExecutingAssembly().Location, typeof(LibraryCommand).FullName)
            {
                ToolTip = "Build the OpenBEP families listed in library/families.csv from Revit's metric templates, with their types and OpenBEP shared parameters. Works with no project open.",
                AvailabilityClassName = typeof(AlwaysAvailable).FullName
            });
            lib.AddItem(new PushButtonData("OpenBepCleanup", "Clean up\nfamilies", Assembly.GetExecutingAssembly().Location, typeof(CleanupCommand).FullName)
            {
                ToolTip = "Keep in each family only the parameters the plan's approved BIM uses need, delete the types nobody placed and freeze sizes that no longer change. Shows every change first; saves each original family before changing it."
            });
            var mats = app.CreateRibbonPanel(tab, "Materials");
            mats.AddItem(new PushButtonData("OpenBepMaterials", "Replace\nmaterials", Assembly.GetExecutingAssembly().Location, typeof(MaterialsCommand).FullName)
            {
                ToolTip = "Find where each material is used and replace, merge, rename or remove materials (and appearance, physical and thermal assets) from a replace list. Shows every element affected first; one Undo reverses the run."
            });
            var views = app.CreateRibbonPanel(tab, "Views");
            views.AddItem(new PushButtonData("OpenBepViews", "Create\nviews", Assembly.GetExecutingAssembly().Location, typeof(CreateViewsCommand).FullName)
            {
                ToolTip = "Make plans and ceiling plans for many levels at once, named by the OpenBEP rule (N-CON-PLAN-EGRESS-2ND-FLR), filed in the browser, with their templates, Title on Sheet and dependents per scope box. Shows every view first; one Undo reverses the run."
            });
            views.AddItem(new PushButtonData("OpenBepSetup", "Set up\nproject", Assembly.GetExecutingAssembly().Location, typeof(SetupCommand).FullName)
            {
                ToolTip = "Check this model's names (levels, views, view templates, phase filters, materials) against the OpenBEP rules and get a plan of renames to review. Nothing changes until you run it; one Undo reverses the run."
            });
            var check = app.CreateRibbonPanel(tab, "Check");
            check.AddItem(new PushButtonData("OpenBepSnapshot", "Export\nsnapshot", Assembly.GetExecutingAssembly().Location, typeof(SnapshotCommand).FullName)
            {
                ToolTip = "Write what this model holds for each value the plan asks (a small JSON file) for the owner's compliance dashboard, by hand or after each save or sync. Reads the model only."
            });
            SnapshotAuto.Hook(app.ControlledApplication);
            AutoTest.Hook(app);   // developer test; does nothing unless %AppData%\OpenBEP\autotest.json exists
            return Result.Succeeded;
        }

        public Result OnShutdown(UIControlledApplication app) => Result.Succeeded;
    }
}
