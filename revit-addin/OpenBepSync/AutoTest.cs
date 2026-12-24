using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using Autodesk.Revit.ApplicationServices;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Architecture;
using Autodesk.Revit.DB.Mechanical;
using Autodesk.Revit.DB.Plumbing;
using Autodesk.Revit.DB.Events;
using Autodesk.Revit.UI;
using Autodesk.Revit.UI.Events;

namespace OpenBepSync
{
    /// <summary>
    /// Developer test, off for everyone else: it runs only when %AppData%\OpenBEP\autotest.json exists. On Revit's first idle moment it
    /// builds the library, checks every family's geometry type by type, places the showroom in a new project, exports PNGs of it,
    /// runs the parameter sync without dialogs, saves the project and closes Revit. Every dialog is answered automatically and logged.
    /// Everything is written to the "out" folder: autotest.log, the PNGs, the project, and autotest-done.txt last.
    /// </summary>
    static class AutoTest
    {
        public static string ConfigPath => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "OpenBEP", "autotest.json");

        static Dictionary<string, string> cfg;
        static string outDir;
        static StreamWriter log;
        static bool started;
        static bool running;   // true only between the start and the end of Run

        public static void Hook(UIControlledApplication app)
        {
            if (!File.Exists(ConfigPath)) return;
            try
            {
                cfg = Regex.Matches(File.ReadAllText(ConfigPath), "\"(\\w+)\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").Cast<Match>()
                    .ToDictionary(m => m.Groups[1].Value, m => Regex.Unescape(m.Groups[2].Value), StringComparer.OrdinalIgnoreCase);
                outDir = Get("out") ?? Path.Combine(Path.GetTempPath(), "OpenBEP-autotest");
                Directory.CreateDirectory(outDir);
                File.Delete(Path.Combine(outDir, "autotest-done.txt"));
                log = new StreamWriter(Path.Combine(outDir, "autotest.log"), false, new UTF8Encoding(false)) { AutoFlush = true };
                Log("OpenBEP autotest, Revit " + app.ControlledApplication.VersionNumber + ", add-in " + typeof(AutoTest).Assembly.Location);
                app.DialogBoxShowing += OnDialog;
                app.Idling += OnIdling;
            }
            catch (Exception ex) { try { File.WriteAllText(Path.Combine(Path.GetTempPath(), "OpenBEP-autotest-error.txt"), ex.ToString()); } catch { } }
        }

        static string Get(string k) => cfg.TryGetValue(k, out var v) && v != "" ? v : null;

        static void Log(string s) { try { log?.WriteLine($"{DateTime.Now:HH:mm:ss} {s}"); } catch { } }

        static void OnDialog(object sender, DialogBoxShowingEventArgs e)
        {
            string text = e is TaskDialogShowingEventArgs td ? td.Message : e is MessageBoxShowingEventArgs mb ? mb.Message : "";
            Log($"DIALOG {e.DialogId}: {text?.Replace("\n", " | ")}");
            // Answer only while the test runs, when only its own project is open. Before or after it, the dialog may be about
            // someone else's model (a person or another tool using the same Revit), so it is left for them to answer.
            if (!running) { Log("  left unanswered: the test is not running"); return; }
            // A "save changes?" question is answered No; everything else OK.
            int r = e.DialogId.IndexOf("Save", StringComparison.OrdinalIgnoreCase) >= 0 ? (int)TaskDialogResult.No : (int)TaskDialogResult.Ok;
            try { e.OverrideResult(r); } catch (Exception ex) { Log("could not answer the dialog: " + ex.Message); }
        }

        static void OnIdling(object sender, IdlingEventArgs e)
        {
            if (started) return;
            started = true;
            var uiapp = (UIApplication)sender;
            uiapp.Idling -= OnIdling;
            var open = uiapp.Application.Documents.Cast<Document>().Select(d => d.Title).ToList();
            if (open.Count > 0)
            {
                // Someone is already working in this Revit: never risk their model. Stop without running and without closing Revit.
                Log("NOT RUN: Revit already has open documents (" + string.Join(", ", open) + "). Start Revit with nothing open.");
                try { File.WriteAllText(Path.Combine(outDir, "autotest-done.txt"), DateTime.Now.ToString("s") + " not run"); } catch { }
                return;
            }
            running = true;
            try { Run(uiapp); }
            catch (Exception ex) { Log("FAILED: " + ex); }
            running = false;
            Log("done");
            var left = uiapp.Application.Documents.Cast<Document>().Select(d => d.Title).ToList();
            try { File.WriteAllText(Path.Combine(outDir, "autotest-done.txt"), DateTime.Now.ToString("s")); } catch { }
            if (Get("exit") != "no")
            {
                // Revit's own exit asks about each open document; these are the test's, so the answers stay automatic.
                Log("exiting Revit; open documents: " + (left.Count == 0 ? "none" : string.Join(", ", left)));
                running = true;
                try { uiapp.PostCommand(RevitCommandId.LookupPostableCommandId(PostableCommand.ExitRevit)); }
                catch (Exception ex) { Log("could not exit Revit: " + ex.Message); }
            }
        }

        static void Run(UIApplication uiapp)
        {
            var app = uiapp.Application;

            // 1. Library.
            var csv = Get("familiesCsv") ?? throw new InvalidOperationException("autotest.json has no familiesCsv");
            var built = new List<(LibFamily f, string path)>();
            var res = LibraryCommand.Build(app, csv, built, out var summary);
            Log($"LIBRARY {res}: {summary.Replace("\n", " ")}");
            var report = Directory.GetFiles(Path.Combine(Path.GetDirectoryName(csv), "rfa", "Revit" + app.VersionNumber), "OpenBEP-library-report.csv").FirstOrDefault();
            if (report != null) foreach (var line in File.ReadAllLines(report).Skip(1)) Log("  report " + line);

            // 2. Each family's geometry, type by type.
            foreach (var (f, path) in built) Inspect(app, f, path);

            // 3. A fresh project from the metric template, saved in the out folder and opened.
            var rte = Get("template") ?? Path.Combine($@"C:\ProgramData\Autodesk\RVT {app.VersionNumber}\Templates\English", "DefaultMetric.rte");
            var rvt = Path.Combine(outDir, "OpenBEP-autotest.rvt");
            var nd = app.NewProjectDocument(rte);
            nd.SaveAs(rvt, new SaveAsOptions { OverwriteExistingFile = true });
            nd.Close(false);
            foreach (var b in Directory.GetFiles(outDir, "OpenBEP-autotest.0*.rvt")) { try { File.Delete(b); } catch { } }
            var uidoc = uiapp.OpenAndActivateDocument(rvt);
            var doc = uidoc.Document;
            Log("PROJECT " + rvt);

            // 4. Showroom.
            var diag = new List<string>();
            var placed = Showroom.Place(doc, built, uidoc.ActiveView, diag, out var view);
            Log("SHOWROOM " + placed.Replace("\n", " | "));
            foreach (var d in diag) Log("  placed " + d);
            if (view != null) { try { uidoc.ActiveView = view; } catch (Exception ex) { Log("could not open the view: " + ex.Message); } }

            // 4b. Wall, floor, roof and ceiling types from compositions.csv.
            var compsCsv = Path.Combine(Path.GetDirectoryName(csv), "compositions.csv");
            if (File.Exists(compsCsv))
            {
                try
                {
                    var comps = CompositionList.Read(compsCsv, out var cerr);
                    foreach (var e in cerr) Log("  compositions error " + e);
                    foreach (var l in CompositionBuilder.Build(doc, comps)) Log("COMPOSITION " + l);
                    foreach (var ht in new FilteredElementCollector(doc).OfClass(typeof(HostObjAttributes)).Cast<HostObjAttributes>().Where(x => x.Name.StartsWith("OB_")))
                    {
                        var cs = ht.GetCompoundStructure();
                        Log($"  type {ht.Name}: {(cs == null ? "no layers" : string.Join(" | ", cs.GetLayers().Select(y => $"{y.Function} {doc.GetElement(y.MaterialId)?.Name} {y.Width * 304.8:0}")))}");
                    }
                }
                catch (Exception ex) { Log("COMPOSITIONS failed: " + ex); }
            }

            // 5. Pictures: the 3D showroom and the level's plan.
            var ids = new List<ElementId>();
            if (view != null) ids.Add(view.Id);
            var lowest = new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>().OrderBy(l => l.Elevation).FirstOrDefault();
            var plan = new FilteredElementCollector(doc).OfClass(typeof(ViewPlan)).Cast<ViewPlan>()
                .FirstOrDefault(v => !v.IsTemplate && v.ViewType == ViewType.FloorPlan && v.GenLevel?.Id == lowest?.Id);
            if (plan != null) ids.Add(plan.Id);
            foreach (var old in Directory.GetFiles(outDir, "showroom*.png")) { try { File.Delete(old); } catch { } }
            try
            {
                var o = new ImageExportOptions
                {
                    ExportRange = ExportRange.SetOfViews, FilePath = Path.Combine(outDir, "showroom"), ZoomType = ZoomFitType.FitToPage,
                    PixelSize = 2400, FitDirection = FitDirectionType.Horizontal, ImageResolution = ImageResolution.DPI_150,
                    HLRandWFViewsFileType = ImageFileType.PNG, ShadowViewsFileType = ImageFileType.PNG
                };
                o.SetViewsAndSheets(ids);
                doc.ExportImage(o);
                foreach (var png in Directory.GetFiles(outDir, "showroom*.png")) Log("PNG " + png);
            }
            catch (Exception ex) { Log("PNG export failed: " + ex.Message); }

            // 6. Parameter sync with the school example, dry run then apply, no dialogs.
            var bindings = Get("bindings");
            if (bindings != null) Sync(app, doc, bindings);

            // 7. IFC4 export with the OpenBEP property set file, after filling the empty OpenBEP parameters with test values.
            var psets = Get("ifcPsets");
            if (psets != null) { FillTestValues(doc); ExportIfc(doc, psets); }

            // 8. Create views and Replace materials, without their windows.
            CreateViews(doc);
            ReplaceMaterials(doc);
            SetUpProject(doc);

            // 9. Snapshot for the compliance dashboard, with the school requirement file.
            var reqs = Get("requirements");
            if (reqs != null) ExportSnapshot(doc, reqs);

            // 10. Clean up families on the door family: unplace all but one type, add a junk parameter, plan, run, read again.
            if (bindings != null) CleanUpFamilies(doc, bindings);

            doc.Save();
            Log("SAVED " + rvt);
        }

        /// <summary>Exports a snapshot twice: as is, then with one door's Mark set to TBD (rolled back), so the series shows one value broken.</summary>
        static void ExportSnapshot(Document doc, string requirements)
        {
            try
            {
                var s = new SnapshotSettings { RequirementFile = requirements, Folder = outDir, Role = "ARCH" };
                var r = SnapshotWriter.Export(doc, s, "manual");
                var copy = Path.Combine(outDir, "snapshot-1.json");
                File.Copy(r.Path, copy, true);
                Log($"SNAPSHOT {Path.GetFileName(r.Path)}: {r.Snapshot.Elements.Count} elements, {r.Snapshot.Model.Warnings} warnings, {r.Snapshot.Model.Levels.Count} levels, {r.Took.TotalSeconds:0.0} s");
                foreach (var g in r.Snapshot.Elements.GroupBy(e => e.Category)) Log($"  snapshot {g.Key}: {g.Count()} elements, {g.Sum(e => e.Values.Count)} values, e.g. {string.Join("; ", g.First().Values.Take(6).Select(kv => kv.Key + "=" + kv.Value))}");
                foreach (var n in r.Notes) Log("  note " + n);
                var door = new FilteredElementCollector(doc).OfCategory(BuiltInCategory.OST_Doors).WhereElementIsNotElementType().FirstOrDefault();
                if (door == null) return;
                using (var t = new Transaction(doc, "OpenBEP autotest: break one Mark"))
                {
                    t.Start();
                    door.get_Parameter(BuiltInParameter.ALL_MODEL_MARK)?.Set("TBD");
                    var r2 = SnapshotWriter.Read(doc, SnapshotReadPlan.FromFile(requirements), "ARCH", "manual", new List<string>());
                    File.WriteAllText(Path.Combine(outDir, "snapshot-2.json"), r2.ToJson(), new UTF8Encoding(false));
                    t.RollBack();
                    Log($"SNAPSHOT second export with door {door.Id} Mark=TBD: {r2.Elements.Count} elements");
                }
            }
            catch (Exception ex) { Log("SNAPSHOT failed: " + ex); }
        }

        static void CleanUpFamilies(Document doc, string bindings)
        {
            try
            {
                var fam = new FilteredElementCollector(doc).OfClass(typeof(Family)).Cast<Family>().FirstOrDefault(f => f.Name.StartsWith("OpenBEP_Door"));
                if (fam == null) { Log("CLEANUP no OpenBEP door family in the project"); return; }
                var symbols = fam.GetFamilySymbolIds().ToList();
                var famName = fam.Name;   // read now: reloading the edited family below can replace the Family element (Revit 2027)
                using (var t = new Transaction(doc, "OpenBEP autotest: keep one door type placed"))
                {
                    t.Start();
                    var others = new FilteredElementCollector(doc).OfClass(typeof(FamilyInstance)).Cast<FamilyInstance>()
                        .Where(i => symbols.Skip(1).Contains(i.Symbol.Id)).Select(i => i.Id).ToList();
                    doc.Delete(others);
                    Log($"CLEANUP deleted {others.Count} door instances of the other types: {t.Commit()}");
                }
                var fd = doc.EditFamily(fam);
                using (var t = new Transaction(fd, "OpenBEP autotest: junk parameter"))
                {
                    t.Start();
                    fd.FamilyManager.AddParameter("Test_Junk", GroupTypeId.Data, SpecTypeId.String.Text, false);
                    t.Commit();
                }
                fd.LoadFamily(doc, new AutoLoadOptions());
                fd.Close(false);
                var keep = KeepList.FromBindingList(File.ReadAllText(bindings, Encoding.UTF8));
                var facts = FamilyCleanup.Read(doc, null, new[] { famName });
                var lines = facts.SelectMany(f => CleanupRules.Plan(f, keep)).ToList();
                foreach (var f in facts) Log("CLEANUP before: " + CleanupRules.Summary(f, lines) + (f.ReadError != null ? " read error " + f.ReadError : ""));
                foreach (var l in lines) Log($"  cleanup {l.Kind} {l.Action} '{l.Current}' {(l.New != "" ? "> '" + l.New + "' " : "")}{l.Used}; {l.Rule} {l.Note}");
                var report = FamilyCleanup.Apply(doc, lines, Path.Combine(outDir, "originals"));
                foreach (var r in report) Log("  cleanup run " + r);
                var after = FamilyCleanup.Read(doc, null, new[] { famName });
                foreach (var f in after) Log($"CLEANUP after: {f.Name} {f.Types.Count} types ({string.Join(", ", f.Types.Select(x => x.name + " " + x.placed))}), {f.Parameters.Count(p => !p.BuiltIn)} own parameters, junk {(f.Parameters.Any(p => p.Name == "Test_Junk") ? "still there" : "gone")}");
            }
            catch (Exception ex) { Log("CLEANUP failed: " + ex); }
        }

        class AutoLoadOptions : IFamilyLoadOptions
        {
            public bool OnFamilyFound(bool familyInUse, out bool overwriteParameterValues) { overwriteParameterValues = true; return true; }
            public bool OnSharedFamilyFound(Family sharedFamily, bool familyInUse, out FamilySource source, out bool overwriteParameterValues) { source = FamilySource.Family; overwriteParameterValues = true; return true; }
        }

        static void CreateViews(Document doc)
        {
            try
            {
                var vc = new ViewCreator(doc);
                var phase = ViewNaming.PhaseCode(vc.Phases.Last().Name);
                var plan = (from l in vc.Levels where vc.IsStorey(l)
                            from t in new[] { "010-PLAN", "020-PLAN-EGRESS", "030-RCP" }
                            select new PlannedView(phase, "CON", t, l.Name)).ToList();
                plan.AddRange(vc.ScopeBoxes.Keys.Select(z => new PlannedView(phase, "CON", "010-PLAN", vc.Levels.First(vc.IsStorey).Name, "", z)));
                var lines = vc.Preview(plan, "ARCH", true, false);
                foreach (var l in lines) Log($"  view {l.Name}: {l.Status}; template '{l.Template}'; title '{l.Title}'; {l.Note}");
                var failures = new List<string>();
                using (var t = new Transaction(doc, "OpenBEP: create views"))
                {
                    t.Start();
                    var made = vc.Create(lines, failures);
                    Log($"VIEWS made {made.Count} of {lines.Count(l => l.Ok)}: {t.Commit()}");
                    foreach (var v in made)
                        Log($"  made {v.Name}: {v.ViewType}, level {(v as ViewPlan)?.GenLevel?.Name}, phase {doc.GetElement(v.get_Parameter(BuiltInParameter.VIEW_PHASE)?.AsElementId() ?? ElementId.InvalidElementId)?.Name}, " +
                            $"phase filter {doc.GetElement(v.get_Parameter(BuiltInParameter.VIEW_PHASE_FILTER)?.AsElementId() ?? ElementId.InvalidElementId)?.Name}, " +
                            $"OB_View_DrawingSet {v.LookupParameter("OB_View_DrawingSet")?.AsString()}, OB_View_Type {v.LookupParameter("OB_View_Type")?.AsString()}, title {v.get_Parameter(BuiltInParameter.VIEW_DESCRIPTION)?.AsString()}");
                }
                foreach (var f in failures) Log("  note " + f);
                var again = new ViewCreator(doc).Preview(plan, "ARCH", true, false);
                Log($"VIEWS second preview: {again.Count(l => l.Status == "exists")} of {again.Count} exist, {again.Count(l => l.Ok)} still to make");
            }
            catch (Exception ex) { Log("VIEWS failed: " + ex); }
        }

        /// <summary>Audits the project, applies the plan (rolled back if it fails), and audits again.</summary>
        static void SetUpProject(Document doc)
        {
            try
            {
                var a = ProjectAudit.Run(doc);
                Log("SETUP before: " + a.Summary());
                foreach (var l in a.Lines) Log($"  plan {l.Kind} {l.Action} '{l.Current}' > '{l.New}' {(l.Apply ? "" : "(not ticked) ")}{l.Note}");
                var csv = Path.Combine(outDir, "setup-plan-test.csv");
                SetupRules.WritePlan(csv, a.Lines);
                Log($"SETUP plan round trip: {SetupRules.ReadPlan(csv, out var w).Count} of {a.Lines.Count} lines back, {w.Count} warnings");
                var failures = new List<string>();
                using (var t = new Transaction(doc, "OpenBEP: set up project"))
                {
                    t.Start();
                    int done = a.Apply(a.Lines, failures);
                    Log($"SETUP applied {done}: {t.Commit()}");
                }
                foreach (var f in failures) Log("  could not " + f);
                var b = ProjectAudit.Run(doc);
                Log("SETUP after: " + b.Summary() + $"; {b.Lines.Count(l => l.Apply && l.Action != SetupAction.Check)} changes still proposed");
                foreach (var l in b.Lines.Where(l => l.Apply && l.Action != SetupAction.Check)) Log($"  left {l.Kind} {l.Action} '{l.Current}' > '{l.New}' {l.Note}");
            }
            catch (Exception ex) { Log("SETUP failed: " + ex); }
        }

        /// <summary>Renames one used material and merges a second into a third, checks, then rolls back so the saved project is unchanged.</summary>
        static void ReplaceMaterials(Document doc)
        {
            try
            {
                var ix = MaterialIndex.Build(doc, ReplaceKind.Materials);
                var used = ix.Names.Where(kv => ix.Uses[kv.Key].Count > 0).OrderByDescending(kv => ix.Uses[kv.Key].Count).ToList();
                Log($"MATERIALS {ix.Names.Count} materials, {used.Count} used, {ix.Uses.Sum(kv => kv.Value.Count)} uses");
                foreach (var kv in used.Take(8)) Log($"  material {kv.Value}: {ix.Uses[kv.Key].Count} uses, e.g. {ix.Uses[kv.Key][0].OwnerLabel} ({ix.Uses[kv.Key][0].Where})");
                if (used.Count < 3) { Log("MATERIALS fewer than 3 used materials, test skipped"); return; }
                var (a, b, c) = (used[0].Value, used[1].Value, used[2].Value);
                var rules = MaterialRules.Resolve(new[] { new MaterialRule(a, "OB_Test_Renamed"), new MaterialRule(b, c) }, ix.Names.Values.ToList(), ix.UseCount);
                foreach (var r in rules) Log($"  rule {r.Rule.Old} > {r.Rule.New}: {r.Action} {r.Note}");
                int usesB = ix.UseCount(b), usesC = ix.UseCount(c);
                using (var t = new Transaction(doc, "OpenBEP: replace materials (test)"))
                {
                    t.Start();
                    doc.GetElement(ix.IdOf(a)).Name = "OB_Test_Renamed";
                    var failures = new List<string>();
                    int changed = ix.Apply(new Dictionary<ElementId, ElementId> { [ix.IdOf(b)] = ix.IdOf(c) }, new HashSet<ElementId>(), failures);
                    doc.Regenerate();
                    var after = MaterialIndex.Build(doc, ReplaceKind.Materials);
                    Log($"MATERIALS changed {changed} uses; {b} now {after.UseCount(b)} uses (was {usesB}, locked {ix.Uses[ix.IdOf(b)].Count(u => u.Locked)}); " +
                        $"{c} now {after.UseCount(c)} (was {usesC}); OB_Test_Renamed {after.UseCount("OB_Test_Renamed")} uses (was {a} {ix.UseCount(a)})");
                    foreach (var f in failures) Log("  could not change " + f);
                    t.RollBack();
                }
                Log($"MATERIALS rolled back: {a} back with {MaterialIndex.Build(doc, ReplaceKind.Materials).UseCount(a)} uses");
                foreach (var k in new[] { ReplaceKind.AppearanceAssets, ReplaceKind.PhysicalAssets, ReplaceKind.ThermalAssets })
                {
                    var ax = MaterialIndex.Build(doc, k);
                    Log($"MATERIALS {k}: {ax.Names.Count} assets, {ax.Uses.Count(kv => kv.Value.Count > 0)} in use");
                }
                var csv = Path.Combine(outDir, "replace-list-test.csv");
                MaterialRules.Write(csv, rules.Select(r => r.Rule));
                Log($"MATERIALS list round trip: {MaterialRules.Read(csv, out var w).Count} lines back, {w.Count} warnings");
            }
            catch (Exception ex) { Log("MATERIALS failed: " + ex); }
        }

        static void Inspect(Application app, LibFamily f, string path)
        {
            Document fd = null;
            try
            {
                fd = app.OpenDocumentFile(path);
                var fam = fd.OwnerFamily;
                var hostParam = fam.get_Parameter(BuiltInParameter.FAMILY_HOSTING_BEHAVIOR);
                Log($"FAMILY {f.Name}: category {fam.FamilyCategory?.Name}, placement {fam.FamilyPlacementType}, hosting {hostParam?.AsValueString() ?? "-"}");
                var fm = fd.FamilyManager;
                foreach (FamilyType ty in fm.Types)
                {
                    using (var t = new Transaction(fd, "inspect"))
                    {
                        t.Start();
                        fm.CurrentType = ty;
                        fd.Regenerate();
                        var forms = new FilteredElementCollector(fd).OfClass(typeof(GenericForm)).Cast<GenericForm>().ToList();
                        double vol = 0; BoundingBoxXYZ box = null;
                        foreach (var g in forms)
                        {
                            foreach (var o in g.get_Geometry(new Options()))
                            {
                                if (!(o is Solid s) || s.Volume <= 0) continue;
                                vol += s.Volume;
                                var bb = s.GetBoundingBox();
                                var mn = bb.Transform.OfPoint(bb.Min); var mx = bb.Transform.OfPoint(bb.Max);
                                box = box == null ? new BoundingBoxXYZ { Min = mn, Max = mx }
                                    : new BoundingBoxXYZ { Min = new XYZ(Math.Min(box.Min.X, mn.X), Math.Min(box.Min.Y, mn.Y), Math.Min(box.Min.Z, mn.Z)), Max = new XYZ(Math.Max(box.Max.X, mx.X), Math.Max(box.Max.Y, mx.Y), Math.Max(box.Max.Z, mx.Z)) };
                            }
                        }
                        var want = f.Types.FirstOrDefault(x => x.Name == ty.Name);
                        string size = box == null ? "NO SOLID" : $"{Mm(box.Max.X - box.Min.X):0} x {Mm(box.Max.Y - box.Min.Y):0} x {Mm(box.Max.Z - box.Min.Z):0} mm from z {Mm(box.Min.Z):0}";
                        string expect = want == null ? "" : $" (wanted {want.W:0} x {want.D:0} x {want.H:0})";
                        Log($"  type {ty.Name}: {forms.Count} forms, {UnitUtils.ConvertFromInternalUnits(vol, UnitTypeId.CubicMeters):0.000} m3, {size}{expect}");
                        t.RollBack();
                    }
                }
            }
            catch (Exception ex) { Log($"FAMILY {f.Name}: inspection failed: {ex.Message}"); }
            finally { fd?.Close(false); }
        }

        static void Sync(Application app, Document doc, string csvPath)
        {
            try
            {
                var required = BindingList.Read(csvPath, out var version, out var warnings);
                var dir = Path.GetDirectoryName(csvPath) ?? "";
                var txt = new[] { "OpenBEP-shared-parameters*.txt", "OpenBEP_SharedParameters*.txt" }.SelectMany(p => Directory.GetFiles(dir, p)).First();
                var previous = app.SharedParametersFilename;
                var defs = new Dictionary<Guid, ExternalDefinition>();
                try
                {
                    app.SharedParametersFilename = txt;
                    foreach (DefinitionGroup g in app.OpenSharedParameterFile().Groups)
                        foreach (Definition d in g.Definitions)
                            if (d is ExternalDefinition ed) defs[ed.GUID] = ed;
                }
                finally { app.SharedParametersFilename = previous; }
                warnings.AddRange(BindingList.Check(required, SharedParameterFile.Parse(File.ReadAllText(txt), out _, out var fileWarnings)));
                warnings.AddRange(fileWarnings);
                var plan = Plan.Build(doc, required, defs, warnings);
                Log($"SYNC dry run ({version}): {plan.Summary().Replace("\n", " | ")}");
                using (var t = new Transaction(doc, "OpenBEP: sync parameters"))
                {
                    t.Start();
                    var done = plan.Apply(doc, app, false);
                    Log($"SYNC apply: {t.Commit()}: {done.Replace("\n", " | ")}");
                }
                var again = Plan.Build(doc, required, defs, new List<string>());
                Log("SYNC second dry run: " + again.Summary().Replace("\n", " | "));
            }
            catch (Exception ex) { Log("SYNC failed: " + ex.Message); }
        }

        // Every empty OB_ parameter on the OpenBEP instances and their types gets a value, so the IFC export writes it.
        // Built-in text parameters the BEP Builder's IDS asks for that the generic families leave empty
        static readonly HashSet<string> TestBuiltIns = new HashSet<string> { "Type Mark", "Mark", "Manufacturer", "Model", "Description", "MCB Rating", "Mounting" };
        // Built-in numbers the IDS asks for that Revit creates as zero
        static readonly HashSet<string> TestNumbers = new HashSet<string> { "Mains", "MCB Rating", "Max #1 Pole Breakers", "Short Circuit Rating", "Number of Poles", "Voltage", "Flow" };
        // Logged for every element that has them, to show which ones Revit lets the test write
        static readonly string[] Watch = { "Light Source", "Initial Color", "Visual Light Transmittance", "Define Thermal Properties by", "Assembly Code", "Part Type",
            "Mains", "MCB Rating", "Mounting", "Max #1 Pole Breakers", "Short Circuit Rating", "Number of Poles", "Voltage", "Flow", "System Name" };

        /// <summary>A value rule from the requirement file: accepted values, bounds and the plan's example.</summary>
        class Rule { public List<object> Allowed; public double? Min, Max; public string Example, Check; }

        /// <summary>Rules by Revit parameter name, from the requirement file, so test values pass the IDS (a fire rating of 60, an STC of 50).</summary>
        static Dictionary<string, Rule> ReadRules(string file)
        {
            var rules = new Dictionary<string, Rule>(StringComparer.OrdinalIgnoreCase);
            if (file == null || !File.Exists(file)) return rules;
            try
            {
                var root = Json.Parse(File.ReadAllText(file, Encoding.UTF8));
                foreach (var et in Json.Arr(root, "elementTypes") ?? new List<object>())
                    foreach (var r in Json.Arr(et, "requirements") ?? new List<object>())
                    {
                        var name = Json.Str(r, "revitParameter");
                        var vr = Json.Obj(r, "valueRule");
                        if (string.IsNullOrEmpty(name) || vr == null || rules.ContainsKey(name)) continue;
                        rules[name] = new Rule
                        {
                            Allowed = Json.Arr(vr, "allowed"),
                            Min = Json.Has(vr, "min") ? Convert.ToDouble(vr["min"], System.Globalization.CultureInfo.InvariantCulture) : (double?)null,
                            Max = Json.Has(vr, "max") ? Convert.ToDouble(vr["max"], System.Globalization.CultureInfo.InvariantCulture) : (double?)null,
                            Example = Json.Str(r, "example"),
                            Check = Json.Str(vr, "check"),
                        };
                    }
            }
            catch (Exception ex) { Log("could not read the rules in " + file + ": " + ex.Message); }
            return rules;
        }

        /// <summary>Sets a value the rule accepts when the current one doesn't pass it. True when it set something.</summary>
        static bool SetValid(Parameter p, Rule r)
        {
            var inv = System.Globalization.CultureInfo.InvariantCulture;
            var allowedNums = r.Allowed?.OfType<double>().ToList() ?? new List<double>();
            var allowedText = r.Allowed?.OfType<string>().ToList() ?? new List<string>();
            double? exampleNum = null;
            var m = Regex.Match(r.Example ?? "", @"-?\d+(\.\d+)?");
            if (m.Success) exampleNum = double.Parse(m.Value, inv);
            bool Ok(double v) => allowedNums.Count > 0 ? allowedNums.Contains(v) : (r.Min == null || v >= r.Min) && (r.Max == null || v <= r.Max) && (r.Min != null || r.Max != null || v != 0);
            double Pick() => allowedNums.Count > 0 ? (allowedNums.FirstOrDefault(v => v != 0) is double a && a != 0 ? a : allowedNums[0])
                : exampleNum is double e && (r.Min == null || e >= r.Min) && (r.Max == null || e <= r.Max) ? e
                : r.Min != null && r.Max != null ? Math.Round((r.Min.Value + r.Max.Value) / 2) : r.Min ?? r.Max ?? 1;
            switch (p.StorageType)
            {
                case StorageType.Integer:
                    if (p.HasValue && Ok(p.AsInteger())) return false;
                    p.Set((int)Pick()); return true;
                case StorageType.Double:
                    if (p.HasValue && p.AsDouble() != 0) return false;
                    return p.SetValueString(Pick().ToString(inv));   // in the project's display units, as the plan writes them
                case StorageType.String:
                    var cur = p.AsString() ?? "";
                    if (allowedText.Count > 0)
                    {
                        if (allowedText.Contains(cur, StringComparer.OrdinalIgnoreCase)) return false;
                        p.Set(allowedText[0]); return true;
                    }
                    return false;   // free text: the general fill below writes a unique test value
                default: return false;
            }
        }

        static void FillTestValues(Document doc)
        {
            int n = 0, ruled = 0;
            var rules = ReadRules(Get("requirements"));
            using (var t = new Transaction(doc, "OpenBEP: test values"))
            {
                var notes = new List<string>();
                Quiet.On(t, notes);   // a duplicate-Mark warning dialog would otherwise roll the whole fill back
                t.Start();
                Topography(doc);
                Systems(doc);
                var insts = new FilteredElementCollector(doc).OfClass(typeof(FamilyInstance)).Cast<FamilyInstance>()
                    .Where(i => i.Symbol.Family.Name.StartsWith("OpenBEP_")).ToList();
                var walls = new FilteredElementCollector(doc).OfClass(typeof(Wall)).Cast<Wall>().ToList();
                // Walls get a UniFormat code the way an office standard's wall types would carry one.
                foreach (var wt in walls.Select(w => w.WallType).Distinct(new IdEq()))
                {
                    var ac = wt.get_Parameter(RevitCompat.AssemblyCode);
                    if (ac != null && !ac.IsReadOnly && string.IsNullOrEmpty(ac.AsString())) { try { ac.Set("B2010"); n++; } catch (Exception ex) { Log("Assembly Code on " + wt.Name + ": " + ex.Message); } }
                }
                var elems = insts.Cast<Element>().Concat(insts.Select(i => (Element)i.Symbol))
                    .Concat(walls).Concat(walls.Select(w => (Element)w.WallType))
                    .Concat(new FilteredElementCollector(doc).OfClass(typeof(TopographySurface)).ToElements())
                    .Concat(new[] { (Element)doc.ProjectInformation }).Distinct(new IdEq()).ToList();
                foreach (var e in elems)
                {
                    var seen = Watch.Select(w => e.LookupParameter(w)).Where(p => p != null).ToList();
                    if (seen.Count > 0) Log($"  WATCH {Describe(e)}: " + string.Join("; ", seen.Select(p =>
                        $"{p.Definition.Name} {p.StorageType}{(p.IsReadOnly ? " read-only" : "")} = {(p.HasValue ? p.AsValueString() ?? p.AsString() : "(none)")}")));
                    foreach (Parameter p in e.Parameters)
                    {
                        if (p.IsReadOnly) continue;
                        string name = p.Definition.Name;
                        if (rules.TryGetValue(name, out var rule))
                        {
                            try { if (SetValid(p, rule)) { n++; ruled++; continue; } }
                            catch (Exception ex) { Log($"  could not set {name} by its rule on {Describe(e)}: {ex.Message}"); }
                            if (p.StorageType != StorageType.String || !string.IsNullOrEmpty(p.AsString())) continue;
                        }
                        bool number = TestNumbers.Contains(name) && (p.StorageType == StorageType.Double && p.AsDouble() == 0 || p.StorageType == StorageType.Integer && p.AsInteger() == 0);
                        if (!number && p.HasValue && (p.StorageType != StorageType.String || p.AsString() != "")) continue;
                        if (!number && !(p.IsShared && OpenBepNames.IsOpenBep(name)) && !(p.StorageType == StorageType.String && TestBuiltIns.Contains(name))) continue;
                        try
                        {
                            if (p.StorageType == StorageType.String) p.Set("test " + name + " " + e.Id.IdValue());   // unique, so no duplicate-mark warning
                            else if (p.StorageType == StorageType.Integer) p.Set(1);
                            else if (p.StorageType == StorageType.Double) p.Set(1.0);
                            else continue;
                            n++;
                        }
                        catch (Exception ex) { if (number) Log($"  could not set {name} on {Describe(e)}: {ex.Message}"); }
                    }
                }
                var r = t.Commit();
                Log($"TEST VALUES: {n} empty OpenBEP and built-in parameters filled ({ruled} by the requirement file's rules, {rules.Count} rules read), {r}" + string.Concat(notes.Select(x => "; " + x)));
            }
        }

        static string Describe(Element e) => e is FamilyInstance fi ? fi.Symbol.FamilyName + " / " + fi.Symbol.Name : e is ElementType et ? "type " + et.Name : e.GetType().Name + " " + e.Name;

        // The exporter writes the first toposurface as the IfcSite, with its parameters, so the site's OpenBEP parameters need one.
        static void Topography(Document doc)
        {
            if (new FilteredElementCollector(doc).OfClass(typeof(TopographySurface)).Any()) return;
            try
            {
                double m = UnitUtils.ConvertToInternalUnits(1, UnitTypeId.Meters);
                var pts = new List<XYZ> { new XYZ(-60 * m, -60 * m, -m), new XYZ(60 * m, -60 * m, -m), new XYZ(60 * m, 60 * m, -m), new XYZ(-60 * m, 60 * m, -m), new XYZ(0, 70 * m, -m) };
                Log("TOPOGRAPHY created " + TopographySurface.Create(doc, pts).Id);
            }
            catch (Exception ex) { Log("TOPOGRAPHY failed: " + ex.Message); }
        }

        // Equipment with a pipe or duct connector joins a system of its own, so it gets a System Name.
        static void Systems(Document doc)
        {
            var eq = new FilteredElementCollector(doc).OfClass(typeof(FamilyInstance)).Cast<FamilyInstance>()
                .Where(i => i.Symbol.Family.Name.StartsWith("OpenBEP_") && i.MEPModel?.ConnectorManager != null).ToList();
            foreach (var i in eq)
                foreach (Connector c in i.MEPModel.ConnectorManager.Connectors)
                {
                    if (c.MEPSystem != null) continue;
                    var set = new ConnectorSet(); set.Insert(c);
                    try
                    {
                        // The system type follows the connector's own (a sprinkler's is Wet Fire Protection).
                        MEPSystem s = c.Domain == Domain.DomainHvac ? (MEPSystem)doc.Create.NewMechanicalSystem(null, set, c.DuctSystemType)
                            : c.Domain == Domain.DomainPiping ? doc.Create.NewPipingSystem(null, set, c.PipeSystemType) : null;
                        if (s != null) Log($"SYSTEM {s.Name} for {Describe(i)}");
                    }
                    catch (Exception ex) { Log($"SYSTEM for {Describe(i)} failed: {ex.Message}"); }
                }
        }

        class IdEq : IEqualityComparer<Element>
        {
            public bool Equals(Element a, Element b) => a.Id == b.Id;
            public int GetHashCode(Element e) => e.Id.GetHashCode();
        }

        static void ExportIfc(Document doc, string psets)
        {
#if REVIT2027_OR_GREATER
            // Revit 2027 ignores the file named in the export options: user-defined property sets are now kept in the document,
            // so they are imported first (a second import replaces the first). Names starting with "Pset" are reserved there,
            // so use the 2027 file that holds the OpenBEP set only.
            using (var t = new Transaction(doc, "OpenBEP: import IFC property sets"))
            {
                t.Start();
                try
                {
                    IFCUserDefinedPropertySet.ImportFromFile(doc, psets, out bool valid);
                    t.Commit();
                    Log($"IFC property sets imported from {psets} (valid file: {valid})");
                }
                catch (Exception ex) { t.RollBack(); Log("IFC property set import failed: " + ex.Message); }
            }
#endif
            var o = new IFCExportOptions { FileVersion = IFCVersion.IFC4, ExportBaseQuantities = true, WallAndColumnSplitting = false };
            o.AddOption("ExportUserDefinedPsets", "true");
            o.AddOption("ExportUserDefinedPsetsFileName", psets);
            o.AddOption("ExportIFCCommonPropertySets", "true");
            o.AddOption("ExportBaseQuantities", "true");   // the property alone did not give Qto_* sets in Revit 2027
            o.AddOption("ExportInternalRevitPropertySets", "false");
            o.AddOption("ExportSchedulesAsPsets", "false");
            o.AddOption("IncludeSiteElevation", "false");
            string name = "OpenBEP-autotest.ifc";
            try { File.Delete(Path.Combine(outDir, name)); } catch { }
            using (var t = new Transaction(doc, "OpenBEP: IFC export"))
            {
                t.Start();
                bool ok;
                try { ok = doc.Export(outDir, name, o); }
                catch (Exception ex) { Log("IFC export failed: " + ex.Message); ok = false; }
                t.RollBack();
                var f = new FileInfo(Path.Combine(outDir, name));
                Log($"IFC export {(ok ? "ok" : "returned false")}: {f.FullName} {(f.Exists ? f.Length + " bytes" : "missing")}");
            }
        }

        static double Mm(double ft) => UnitUtils.ConvertFromInternalUnits(ft, UnitTypeId.Millimeters);
    }
}
