using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Autodesk.Revit.DB;

namespace OpenBepSync
{
    /// <summary>
    /// The Revit side of Clean up families: reads every loadable family of the project (types, how many are placed,
    /// parameters, what drives the shape) and applies the ticked lines of the cleanup plan. CleanupRules decides.
    /// </summary>
    public static class FamilyCleanup
    {
        static Dictionary<BuiltInParameter, string> englishNames;

        /// <summary>English name of a built-in parameter, so the plan matches in French Revit too; null when not in the list.</summary>
        static string EnglishName(BuiltInParameter bip)
        {
            if (englishNames == null)
            {
                englishNames = new Dictionary<BuiltInParameter, string>();
                foreach (var kv in SnapshotWriter.BuiltIns)
                    foreach (var n in kv.Value)
                        if (Enum.TryParse(n, out BuiltInParameter b) && !englishNames.ContainsKey(b)) englishNames[b] = kv.Key;
            }
            return englishNames.TryGetValue(bip, out var s) ? s : null;
        }

        static IEnumerable<Family> Families(Document doc) =>
            new FilteredElementCollector(doc).OfClass(typeof(Family)).Cast<Family>()
                .Where(f => f.FamilyCategory != null && f.FamilyCategory.CategoryType == CategoryType.Model)
                .OrderBy(f => f.FamilyCategory.Name).ThenBy(f => f.Name);

        /// <summary>Reads every model family. Each family document is opened, read and closed without saving.</summary>
        public static List<FamilyFacts> Read(Document doc, Action<int, int, string> progress = null, ICollection<string> onlyFamilies = null)
        {
            var placed = new FilteredElementCollector(doc).OfClass(typeof(FamilyInstance)).Cast<FamilyInstance>()
                .GroupBy(i => i.Symbol.Id).ToDictionary(g => g.Key, g => g.Count());
            var list = Families(doc).Where(f => onlyFamilies == null || onlyFamilies.Contains(f.Name)).ToList();
            var res = new List<FamilyFacts>();
            for (int i = 0; i < list.Count; i++)
            {
                var f = list[i];
                progress?.Invoke(i, list.Count, f.Name);
                var facts = new FamilyFacts
                {
                    Name = f.Name, Category = f.FamilyCategory.Name, CategoryId = CategoryId(f.FamilyCategory),
                    InPlace = f.IsInPlace, Editable = f.IsEditable
                };
                foreach (var id in f.GetFamilySymbolIds())
                {
                    var s = doc.GetElement(id);
                    facts.Types.Add((s?.Name ?? "", placed.TryGetValue(id, out var n) ? n : 0));
                }
                if (!f.IsInPlace && f.IsEditable && facts.Types.Any(t => t.placed > 0)) ReadFamilyDocument(doc, f, facts);
                res.Add(facts);
            }
            return res;
        }

        static string CategoryId(Category c)
        {
            try { return ((BuiltInCategory)c.Id.IntegerValue).ToString(); } catch { return ""; }
        }

        static void ReadFamilyDocument(Document doc, Family f, FamilyFacts facts)
        {
            Document fd = null;
            try
            {
                fd = doc.EditFamily(f);
                var fm = fd.FamilyManager;
                var labelled = new HashSet<ElementId>();
                foreach (var d in new FilteredElementCollector(fd).OfClass(typeof(Dimension)).Cast<Dimension>())
                {
                    try { var lp = d.FamilyLabel; if (lp != null) labelled.Add(lp.Id); } catch { }
                }
                foreach (var a in new FilteredElementCollector(fd).OfClass(typeof(BaseArray)).Cast<BaseArray>())
                {
                    try { var lp = a.Label; if (lp != null) labelled.Add(lp.Id); } catch { }
                }
                var types = fm.Types.Cast<FamilyType>().ToList();
                foreach (FamilyParameter p in fm.Parameters)
                {
                    var def = p.Definition as InternalDefinition;
                    bool builtIn = p.Id.IntegerValue < 0;
                    var pf = new FamilyParamFacts
                    {
                        Name = builtIn && def != null ? EnglishName(def.BuiltInParameter) ?? p.Definition.Name : p.Definition.Name,
                        BuiltIn = builtIn,
                        Shared = p.IsShared,
                        Guid = p.IsShared ? p.GUID : Guid.Empty,
                        Instance = p.IsInstance,
                        Reporting = p.IsReporting,
                        Formula = p.Formula ?? "",
                        DrivesGeometry = labelled.Contains(p.Id) || (p.AssociatedParameters != null && p.AssociatedParameters.Size > 0)
                    };
                    foreach (var t in types)
                    {
                        try
                        {
                            if (!t.HasValue(p)) { pf.ValueByType[t.Name] = ""; continue; }
                            pf.ValueByType[t.Name] = p.StorageType == StorageType.String ? t.AsString(p) ?? "" : t.AsValueString(p) ?? "";
                        }
                        catch { pf.ValueByType[t.Name] = ""; }
                    }
                    facts.Parameters.Add(pf);
                }
            }
            catch (Exception ex) { facts.ReadError = ex.Message; }
            finally { try { fd?.Close(false); } catch { } }
        }

        class LoadOptions : IFamilyLoadOptions
        {
            public bool OnFamilyFound(bool familyInUse, out bool overwriteParameterValues) { overwriteParameterValues = true; return true; }
            public bool OnSharedFamilyFound(Family sharedFamily, bool familyInUse, out FamilySource source, out bool overwriteParameterValues)
            { source = FamilySource.Family; overwriteParameterValues = true; return true; }
        }

        /// <summary>
        /// Applies the ticked lines, family by family: a copy of the original .rfa is saved in backupDir first; types are
        /// deleted, parameters removed (frozen at the value of a type still used) or emptied; the family is reloaded with its
        /// values; then the project types it no longer has are deleted (Revit keeps them on reload). A family that fails is
        /// left as it was and reported; the others go on. Returns one report line per change.
        /// </summary>
        public static List<string> Apply(Document doc, IEnumerable<CleanupLine> lines, string backupDir, Action<int, int, string> progress = null)
        {
            var report = new List<string>();
            var byFamily = lines.Where(l => l.Apply && CleanupAction.Changes(l.Action)).GroupBy(l => l.Family).ToList();
            var families = Families(doc).ToDictionary(f => f.Name, f => f);
            Directory.CreateDirectory(backupDir);
            for (int i = 0; i < byFamily.Count; i++)
            {
                var g = byFamily[i];
                progress?.Invoke(i, byFamily.Count, g.Key);
                if (!families.TryGetValue(g.Key, out var fam)) { report.Add($"{g.Key}: not in the model; skipped."); continue; }
                Document fd = null;
                try
                {
                    var keepTypes = fam.GetFamilySymbolIds().Select(id => doc.GetElement(id)?.Name).Where(n => n != null)
                        .Except(g.Where(l => l.Action == CleanupAction.DeleteType).Select(l => l.Current)).ToList();
                    if (keepTypes.Count == 0) { report.Add($"{g.Key}: the plan would delete every type; skipped."); continue; }
                    // The backup's file name becomes the family name on reload, so it must be the family name exactly.
                    if (Safe(g.Key) != g.Key) { report.Add($"{g.Key}: the name has characters a file name can't hold; skipped (rename the family first)."); continue; }
                    fd = doc.EditFamily(fam);
                    var backup = Path.Combine(backupDir, g.Key + ".rfa");
                    fd.SaveAs(backup, new SaveAsOptions { OverwriteExistingFile = true, MaximumBackups = 1 });
                    var fm = fd.FamilyManager;
                    using (var t = new Transaction(fd, "OpenBEP: clean up family"))
                    {
                        t.Start();
                        foreach (var l in g.Where(l => l.Action == CleanupAction.DeleteType))
                        {
                            var ft = fm.Types.Cast<FamilyType>().FirstOrDefault(x => x.Name == l.Current);
                            if (ft == null) { report.Add($"{g.Key}: type {l.Current} not found."); continue; }
                            fm.CurrentType = ft;
                            fm.DeleteCurrentType();
                            report.Add($"{g.Key}: deleted type {l.Current}");
                        }
                        // Freeze at a type still used: removed parameters keep the current type's values.
                        var keep = fm.Types.Cast<FamilyType>().FirstOrDefault(x => keepTypes.Contains(x.Name));
                        if (keep != null) fm.CurrentType = keep;
                        foreach (var l in g.Where(l => l.Action == CleanupAction.RemoveParameter || l.Action == CleanupAction.MakeStatic)
                                           .OrderByDescending(l => FormulaDepth(fm, l.Current)))
                        {
                            var p = Find(fm, l.Current);
                            if (p == null) { report.Add($"{g.Key}: parameter {l.Current} not found."); continue; }
                            if (p.Id.IntegerValue < 0) { report.Add($"{g.Key}: {l.Current} is built-in and can't be removed."); continue; }
                            fm.RemoveParameter(p);
                            report.Add($"{g.Key}: {(l.Action == CleanupAction.MakeStatic ? "froze " + l.Current + " at " + l.New : "removed " + l.Current)}");
                        }
                        foreach (var l in g.Where(l => l.Action == CleanupAction.Empty))
                        {
                            var p = Find(fm, l.Current);
                            if (p == null || p.StorageType != StorageType.String && p.StorageType != StorageType.Double) { report.Add($"{g.Key}: {l.Current} not emptied."); continue; }
                            foreach (FamilyType ft in fm.Types)
                            {
                                fm.CurrentType = ft;
                                if (p.StorageType == StorageType.String) fm.Set(p, ""); else fm.Set(p, 0.0);
                            }
                            report.Add($"{g.Key}: emptied {l.Current}");
                        }
                        if (keep != null) fm.CurrentType = keep;
                        t.Commit();
                    }
                    fd.LoadFamily(doc, new LoadOptions());
                    fd.Close(false);
                    fd = null;
                    // Revit keeps project types the family no longer has: delete the ones nothing uses.
                    var gone = new HashSet<string>(g.Where(l => l.Action == CleanupAction.DeleteType).Select(l => l.Current));
                    var fam2 = new FilteredElementCollector(doc).OfClass(typeof(Family)).Cast<Family>().FirstOrDefault(f => f.Name == g.Key);
                    var leftovers = fam2?.GetFamilySymbolIds().Where(id => gone.Contains(doc.GetElement(id)?.Name ?? "")).ToList() ?? new List<ElementId>();
                    if (leftovers.Count > 0)
                    {
                        using (var t = new Transaction(doc, "OpenBEP: delete unused types"))
                        {
                            t.Start();
                            doc.Delete(leftovers);
                            t.Commit();
                        }
                        report.Add($"{g.Key}: deleted {leftovers.Count} leftover project types");
                    }
                }
                catch (Exception ex)
                {
                    report.Add($"{g.Key}: FAILED, left as it was: {ex.Message}");
                    try { fd?.Close(false); } catch { }
                }
            }
            return report;
        }

        static FamilyParameter Find(FamilyManager fm, string name)
        {
            foreach (FamilyParameter p in fm.Parameters)
            {
                if (p.Definition.Name == name) return p;
                if (p.Id.IntegerValue < 0 && p.Definition is InternalDefinition d && EnglishName(d.BuiltInParameter) == name) return p;
            }
            return null;
        }

        /// <summary>How many other parameters' formulas read this one: those are removed last, after the ones that read them.</summary>
        static int FormulaDepth(FamilyManager fm, string name)
        {
            int n = 0;
            foreach (FamilyParameter p in fm.Parameters) if (!string.IsNullOrEmpty(p.Formula) && CleanupRules.FormulaUses(p.Formula, name)) n++;
            return -n;
        }

        static string Safe(string s) => string.Join("_", (s ?? "family").Split(Path.GetInvalidFileNameChars()));
    }
}
