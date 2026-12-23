using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.Revit.DB;

namespace OpenBepSync
{
    /// <summary>
    /// Builds the wall, floor, roof and ceiling types of library/compositions.csv in a project or template: each type is
    /// duplicated from one of Revit's own basic types, given its layers (OB_ materials, created when missing, with their
    /// class), its Function (walls), Assembly Code and Description. A type that already exists is updated in place.
    /// </summary>
    public static class CompositionBuilder
    {
        public static List<string> Build(Document doc, IList<Composition> comps)
        {
            var log = new List<string>();
            var materials = new FilteredElementCollector(doc).OfClass(typeof(Material)).Cast<Material>().GroupBy(m => m.Name).ToDictionary(g => g.Key, g => g.First());
            using (var t = new Transaction(doc, "OpenBEP: build compositions"))
            {
                t.Start();
                foreach (var c in comps)
                {
                    try
                    {
                        var type = TypeFor(doc, c, log);
                        if (type == null) continue;
                        var layers = new List<CompoundStructureLayer>();
                        foreach (var l in c.Layers)
                        {
                            var mid = MaterialId(doc, materials, l, log);
                            var fn = (MaterialFunctionAssignment)Enum.Parse(typeof(MaterialFunctionAssignment), l.Function);
                            layers.Add(new CompoundStructureLayer(l.ThicknessMm / 304.8, fn, mid));
                        }
                        var cs = CompoundStructure.CreateSimpleCompoundStructure(layers);
                        // Core = the Structure layers (and what lies between them); shells outside and inside.
                        int first = c.Layers.FindIndex(l => l.Function == "Structure"), last = c.Layers.FindLastIndex(l => l.Function == "Structure");
                        if (first >= 0) { cs.SetNumberOfShellLayers(ShellLayerType.Exterior, first); cs.SetNumberOfShellLayers(ShellLayerType.Interior, c.Layers.Count - 1 - last); }
                        int structural = c.Layers.FindIndex(l => l.Function == "Structure");
                        if (structural >= 0) { try { cs.StructuralMaterialIndex = structural; } catch { } }
                        if (c.Kind == "Floor" || c.Kind == "Ceiling")
                        {
                            // Floors and ceilings have no end caps or opening wrapping; Revit 2027 refuses the wall defaults that
                            // CreateSimpleCompoundStructure gives ("wrong EndCap condition"), so keep the type's own settings.
                            var own = type.GetCompoundStructure();
                            if (own != null) { try { cs.EndCap = own.EndCap; cs.OpeningWrapping = own.OpeningWrapping; } catch (Exception ex) { log.Add($"{c.Name}: end cap: {ex.Message}"); } }
                        }
                        bool valid = cs.IsValid(doc, out var errs, out var pairErrs);
                        if (!valid && errs != null && errs.Values.Contains(CompoundStructureError.BadShellOrder))
                        {
                            // Revit wants layer priorities to rise from the core to each face (Structure 1, Substrate 2, Insulation 3,
                            // finishes 4 and 5). A slab on insulation over gravel breaks that, so the core takes in every layer instead.
                            cs.SetNumberOfShellLayers(ShellLayerType.Exterior, 0);
                            cs.SetNumberOfShellLayers(ShellLayerType.Interior, 0);
                            valid = cs.IsValid(doc, out errs, out pairErrs);
                            if (valid) log.Add($"{c.Name}: layer order breaks Revit's shell rule, so the core holds every layer.");
                        }
                        if (!valid)
                        {
                            var why = string.Join("; ", (errs ?? new Dictionary<int, CompoundStructureError>()).Select(e => (e.Key < 0 ? "structure" : "layer " + (e.Key + 1)) + " " + e.Value));
                            log.Add($"{c.Name}: Revit refused the layers ({(errs?.Count ?? 0) + (pairErrs?.Count ?? 0)} problems: {why}); skipped.");
                            continue;
                        }
                        type.SetCompoundStructure(cs);
                        Set(type, RevitCompat.AssemblyCode, c.AssemblyCode);
                        Set(type, BuiltInParameter.ALL_MODEL_DESCRIPTION, c.Description);
                        Set(type, BuiltInParameter.ALL_MODEL_TYPE_COMMENTS, c.NameFr);
                        if (c.Kind == "Wall")
                        {
                            var fp = type.get_Parameter(BuiltInParameter.FUNCTION_PARAM);
                            int fv = Array.IndexOf(CompositionList.WallFunctions, c.Function);   // Revit's WallFunction order: Interior 0, Exterior 1, ...
                            int[] revit = { 1, 0, 2, 3, 4, 5 };
                            if (fp != null && !fp.IsReadOnly && fv >= 0) fp.Set(revit[fv]);
                        }
                        log.Add($"{c.Name}: {c.Layers.Count} layers, {c.TotalMm:0} mm");
                    }
                    catch (Exception ex) { log.Add($"{c.Name}: failed: {ex.Message}"); }
                }
                t.Commit();
            }
            return log;
        }

        static HostObjAttributes TypeFor(Document doc, Composition c, List<string> log)
        {
            IEnumerable<HostObjAttributes> all;
            switch (c.Kind)
            {
                case "Wall": all = new FilteredElementCollector(doc).OfClass(typeof(WallType)).Cast<WallType>().Where(w => w.Kind == WallKind.Basic); break;
                case "Floor": all = new FilteredElementCollector(doc).OfClass(typeof(FloorType)).Cast<FloorType>().Where(f => !f.IsFoundationSlab); break;
                case "Roof": all = new FilteredElementCollector(doc).OfClass(typeof(RoofType)).Cast<RoofType>(); break;
                case "Ceiling": all = new FilteredElementCollector(doc).OfClass(typeof(CeilingType)).Cast<CeilingType>(); break;
                default: log.Add($"{c.Name}: unknown kind {c.Kind}"); return null;
            }
            var list = all.ToList();
            var existing = list.FirstOrDefault(x => x.Name == c.Name);
            if (existing != null) return existing;
            var basis = list.FirstOrDefault(x => x.GetCompoundStructure() != null);
            if (basis == null) { log.Add($"{c.Name}: the project has no {c.Kind.ToLowerInvariant()} type with layers to start from; skipped."); return null; }
            return basis.Duplicate(c.Name) as HostObjAttributes;
        }

        static ElementId MaterialId(Document doc, Dictionary<string, Material> materials, CompositionLayer l, List<string> log)
        {
            if (materials.TryGetValue(l.Material, out var m)) return m.Id;
            var id = Material.Create(doc, l.Material);
            m = (Material)doc.GetElement(id);
            m.MaterialClass = CompositionList.MaterialClass(l.Material) ?? "";
            var fr = m.LookupParameter("OB_Description_FR");
            if (fr != null && !fr.IsReadOnly) fr.Set(l.MaterialFr);
            materials[l.Material] = m;
            log.Add($"material {l.Material} created (class {m.MaterialClass})");
            return id;
        }

        static void Set(Element e, BuiltInParameter bp, string v)
        {
            var p = e.get_Parameter(bp);
            if (p != null && !p.IsReadOnly && v != null) p.Set(v);
        }
    }
}
