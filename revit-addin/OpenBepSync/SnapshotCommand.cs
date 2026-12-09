using System;
using System.IO;
using System.Linq;
using System.Windows.Interop;
using Autodesk.Revit.ApplicationServices;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Events;
using Autodesk.Revit.UI;
using TaskDialog = Autodesk.Revit.UI.TaskDialog;


namespace OpenBepSync
{
    /// <summary>Export snapshot: writes what the model holds against the plan, for the owner's compliance dashboard. Reads only.</summary>
    [Transaction(TransactionMode.ReadOnly)]
    public class SnapshotCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            var doc = data.Application.ActiveUIDocument?.Document;
            if (doc == null || doc.IsFamilyDocument) { TaskDialog.Show("OpenBEP", "Open a project first."); return Result.Cancelled; }
            var win = new SnapshotWindow(doc);
            new WindowInteropHelper(win).Owner = data.Application.MainWindowHandle;
            win.ShowDialog();
            return Result.Succeeded;
        }
    }

    /// <summary>Automatic export after save or sync with central, when the project's settings ask for it. Never a dialog.</summary>
    public static class SnapshotAuto
    {
        public static void Hook(ControlledApplication app)
        {
            app.DocumentSynchronizedWithCentral += (s, e) => Run(e.Document, "sync");
            app.DocumentSaved += (s, e) => Run(e.Document, "save");
        }

        static void Run(Document doc, string trigger)
        {
            try
            {
                if (doc == null || doc.IsFamilyDocument) return;
                var model = SnapshotWriter.ModelPath(doc);
                if (string.IsNullOrEmpty(model)) return;
                var s = SnapshotSettings.Load(model);
                if (!(trigger == "sync" ? s.AutoOnSync : s.AutoOnSave) || s.Problem() != null || !s.AutoDue(DateTimeOffset.Now)) return;
                var r = SnapshotWriter.Export(doc, s, trigger);
                s.LastExport = r.Snapshot.Exported;
                s.Save(model);
                Log(s.Folder, $"{DateTime.Now:s} {trigger}: {Path.GetFileName(r.Path)}, {r.Snapshot.Elements.Count} elements, {r.Took.TotalSeconds:0.0} s");
            }
            catch (Exception ex)
            {
                try { Log(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "OpenBEP"), $"{DateTime.Now:s} {trigger}: export failed: {ex.Message}"); } catch { }
            }
        }

        static void Log(string folder, string line)
        {
            try { Directory.CreateDirectory(folder); File.AppendAllText(Path.Combine(folder, "openbep-snapshot.log"), line + Environment.NewLine); } catch { }
        }
    }
}
