using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using Autodesk.Revit.DB;

namespace OpenBepSync
{
    /// <summary>
    /// Reads a Revit model into a snapshot (compliance/SNAPSHOT.md), following the read plan worked out from the plan's
    /// requirement file. Reads only; never changes the model. revit-addin/docs/continuous-check.md is the specification.
    /// </summary>
    public static class SnapshotWriter
    {
        /// <summary>
        /// Built-in parameters, by the English name the requirement file uses, so a model made in French Revit gives the
        /// same keys ("Indice de résistance au feu" is written as "Fire Rating"). Names are tried with Enum.TryParse, so a
        /// name missing from a Revit version is skipped. The shown name is always tried first.
        /// </summary>
        internal static readonly Dictionary<string, string[]> BuiltIns = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
        {
            ["Assembly Code"] = new[] { "ASSEMBLY_CODE", "UNIFORMAT_CODE" },
            ["Description"] = new[] { "ALL_MODEL_DESCRIPTION" },
            ["Manufacturer"] = new[] { "ALL_MODEL_MANUFACTURER" },
            ["Model"] = new[] { "ALL_MODEL_MODEL" },
            ["Mark"] = new[] { "ALL_MODEL_MARK", "DOOR_NUMBER" },
            ["Type Mark"] = new[] { "ALL_MODEL_TYPE_MARK", "WINDOW_TYPE_ID" },
            ["Type Name"] = new[] { "ALL_MODEL_TYPE_NAME", "SYMBOL_NAME_PARAM" },
            ["Type Comments"] = new[] { "ALL_MODEL_TYPE_COMMENTS" },
            ["Cost"] = new[] { "ALL_MODEL_COST" },
            ["URL"] = new[] { "ALL_MODEL_URL" },
            ["Phase Created"] = new[] { "PHASE_CREATED" },
            ["Phase Demolished"] = new[] { "PHASE_DEMOLISHED" },
            ["Fire Rating"] = new[] { "FIRE_RATING", "DOOR_FIRE_RATING" },
            ["Function"] = new[] { "FUNCTION_PARAM" },
            ["Structural Usage"] = new[] { "WALL_STRUCTURAL_USAGE_PARAM" },
            ["Structural Material"] = new[] { "STRUCTURAL_MATERIAL_PARAM" },
            ["Material"] = new[] { "MATERIAL_ID_PARAM" },
            ["Export to IFC As"] = new[] { "IFC_EXPORT_ELEMENT_AS", "IFC_EXPORT_ELEMENT_TYPE_AS" },
            ["Area"] = new[] { "HOST_AREA_COMPUTED", "ROOM_AREA" },
            ["Volume"] = new[] { "HOST_VOLUME_COMPUTED", "ROOM_VOLUME" },
            ["Length"] = new[] { "CURVE_ELEM_LENGTH", "INSTANCE_LENGTH_PARAM" },
            ["Width"] = new[] { "FAMILY_WIDTH_PARAM", "DOOR_WIDTH", "WINDOW_WIDTH", "WALL_ATTR_WIDTH_PARAM", "RBS_CURVE_WIDTH_PARAM" },
            ["Height"] = new[] { "FAMILY_HEIGHT_PARAM", "DOOR_HEIGHT", "WINDOW_HEIGHT", "RBS_CURVE_HEIGHT_PARAM" },
            ["Number"] = new[] { "ROOM_NUMBER" },
            ["Name"] = new[] { "ROOM_NAME" },
            ["Sill Height"] = new[] { "INSTANCE_SILL_HEIGHT_PARAM" },
            ["Unconnected Height"] = new[] { "WALL_USER_HEIGHT_PARAM" },
            ["Default Thickness"] = new[] { "FLOOR_ATTR_DEFAULT_THICKNESS_PARAM", "ROOF_ATTR_DEFAULT_THICKNESS_PARAM" },
            ["Thermal Resistance (R)"] = new[] { "ANALYTICAL_THERMAL_RESISTANCE" },
            ["Thermal Transmittance (U)"] = new[] { "ANALYTICAL_THERMAL_TRANSMITTANCE", "ANALYTICAL_HEAT_TRANSFER_COEFFICIENT" },
            ["Size"] = new[] { "RBS_CALCULATED_SIZE" },
            ["System Classification"] = new[] { "RBS_SYSTEM_CLASSIFICATION_PARAM" },
            ["System Name"] = new[] { "RBS_SYSTEM_NAME_PARAM" },
            ["Insulation Type"] = new[] { "RBS_REFERENCE_INSULATION_TYPE" },
            ["Insulation Thickness"] = new[] { "RBS_REFERENCE_INSULATION_THICKNESS" },
            ["Lining Type"] = new[] { "RBS_REFERENCE_LINING_TYPE" },
            ["Lining Thickness"] = new[] { "RBS_REFERENCE_LINING_THICKNESS" },
            ["Panel"] = new[] { "RBS_ELEC_CIRCUIT_PANEL_PARAM" },
            ["Circuit Number"] = new[] { "RBS_ELEC_CIRCUIT_NUMBER" },
            ["Elevation from Level"] = new[] { "INSTANCE_ELEVATION_PARAM" },
        };

        public class Result
        {
            public Snapshot Snapshot;
            public string Path;
            public TimeSpan Took;
            public List<string> Notes = new List<string>();
        }

        /// <summary>The model's file name: the central model's when workshared, so every user's local copy gives the same title.</summary>
        public static string ModelPath(Document doc)
        {
            try
            {
                if (doc.IsWorkshared)
                {
                    var central = doc.GetWorksharingCentralModelPath();
                    if (central != null) { var p = ModelPathUtils.ConvertModelPathToUserVisiblePath(central); if (!string.IsNullOrEmpty(p)) return p; }
                }
            }
            catch { }
            return doc.PathName;
        }

        public static string DocumentTitle(Document doc)
        {
            var p = ModelPath(doc);
            if (!string.IsNullOrEmpty(p)) { var n = System.IO.Path.GetFileName(p.TrimEnd('/', '\\')); if (n != "") return n.EndsWith(".rvt", StringComparison.OrdinalIgnoreCase) ? n : n + ".rvt"; }
            return doc.Title.EndsWith(".rvt", StringComparison.OrdinalIgnoreCase) ? doc.Title : doc.Title + ".rvt";
        }

        /// <summary>Reads the model and writes the snapshot file into the settings' folder.</summary>
        public static Result Export(Document doc, SnapshotSettings s, string trigger)
        {
            var sw = Stopwatch.StartNew();
            var plan = SnapshotReadPlan.FromFile(s.RequirementFile);
            var r = new Result();
            var snap = Read(doc, plan, s.Role.Trim().ToUpperInvariant(), trigger, r.Notes);
            snap.Exported = DateTimeOffset.Now;
            r.Snapshot = snap;
            r.Path = System.IO.Path.Combine(s.Folder, Snapshot.FileName(snap.DocumentTitle, snap.Exported, snap.Role));
            File.WriteAllText(r.Path, snap.ToJson(), new UTF8Encoding(false));
            r.Took = sw.Elapsed;
            return r;
        }

        public static Snapshot Read(Document doc, SnapshotReadPlan plan, string role, string trigger, List<string> notes)
        {
            var snap = new Snapshot
            {
                DocumentTitle = DocumentTitle(doc),
                Role = role,
                Workshared = doc.IsWorkshared,
                RevitVersion = doc.Application.VersionNumber,
                PlanName = plan.PlanName,
                PlanFingerprint = plan.Fingerprint,
                Trigger = Snapshot.Triggers.Contains(trigger) ? trigger : "manual",
                Addin = "OpenBepSync " + typeof(SnapshotWriter).Assembly.GetName().Version
            };
            ReadModelFacts(doc, snap.Model, notes);

            var types = new Dictionary<ElementId, Element>();
            var typeValues = new Dictionary<(ElementId, string), (bool has, string value, string name)>();
            var worksets = doc.IsWorkshared ? doc.GetWorksetTable() : null;
            var levels = new FilteredElementCollector(doc).OfClass(typeof(Level)).ToDictionary(l => l.Id, l => l.Name);
            var seen = new HashSet<ElementId>();
            foreach (var cat in plan.Categories)
            {
                if (cat.RevitId == null || !Enum.TryParse(cat.RevitId, out BuiltInCategory bic)) { notes.Add($"{cat.Category}: no Revit category id in the requirement file; skipped."); continue; }
                IList<Element> elems;
                try { elems = new FilteredElementCollector(doc).OfCategory(bic).WhereElementIsNotElementType().ToElements(); }
                catch (Exception ex) { notes.Add($"{cat.Category}: {ex.Message}"); continue; }
                foreach (var e in elems)
                {
                    if (e.Category == null || !seen.Add(e.Id)) continue;
                    var tid = e.GetTypeId();
                    Element type = null;
                    if (tid != ElementId.InvalidElementId && !types.TryGetValue(tid, out type)) { type = doc.GetElement(tid); types[tid] = type; }
                    var x = new SnapshotElement
                    {
                        Id = e.Id.IdValue(),
                        UniqueId = e.UniqueId,
                        Category = e.Category.Name,
                        CategoryId = cat.RevitId,
                        Family = e is FamilyInstance fi ? fi.Symbol?.FamilyName : (type as ElementType)?.FamilyName,
                        Type = type?.Name ?? "",
                        Level = LevelOf(e, levels),
                        Workset = worksets != null ? worksets.GetWorkset(e.WorksetId)?.Name : null,
                        Material = MaterialOf(doc, e)
                    };
                    foreach (var name in cat.Parameters)
                    {
                        var (has, value) = Value(doc, e, type, name, typeValues);
                        if (has) x.Values[name] = value;
                    }
                    foreach (var (req, anyOf) in cat.Lookups)
                    {
                        var (has, value, shown) = LookUp(doc, e, type, anyOf, typeValues);
                        if (has && !x.Values.ContainsKey(shown)) x.Values[shown] = value;
                    }
                    snap.Elements.Add(x);
                }
            }
            return snap;
        }

        static void ReadModelFacts(Document doc, SnapshotModelFacts m, List<string> notes)
        {
            const double mm = 304.8;
            try
            {
                var warnings = doc.GetWarnings();
                m.Warnings = warnings.Count;
                foreach (var w in warnings)
                    if (w.GetFailureDefinitionId() == BuiltInFailures.OverlapFailures.DuplicateInstances)
                        foreach (var id in w.GetFailingElements()) if (!m.IdenticalInstances.Contains(id.IdValue())) m.IdenticalInstances.Add(id.IdValue());
            }
            catch (Exception ex) { notes.Add("warnings: " + ex.Message); }
            foreach (var l in new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>().OrderBy(l => l.Elevation))
                m.Levels.Add((l.Name, l.Elevation * mm));
            foreach (var g in new FilteredElementCollector(doc).OfClass(typeof(Grid)).Cast<Grid>())
            {
                try
                {
                    var c = g.Curve;
                    XYZ a = c.GetEndPoint(0), b = c.GetEndPoint(1);
                    m.Grids.Add((g.Name, new[] { a.X * mm, a.Y * mm, b.X * mm, b.Y * mm }));
                }
                catch { m.Grids.Add((g.Name, new double[0])); }
            }
            if (doc.IsWorkshared)
                m.Worksets.AddRange(new FilteredWorksetCollector(doc).OfKind(WorksetKind.UserWorkset).Select(w => w.Name));
            m.Views3d.AddRange(new FilteredElementCollector(doc).OfClass(typeof(View3D)).Cast<View3D>().Where(v => !v.IsTemplate).Select(v => v.Name).OrderBy(n => n));
            m.InPlaceFamilies = new FilteredElementCollector(doc).OfClass(typeof(Family)).Cast<Family>().Count(f => f.IsInPlace);
            m.ImportedCad = new FilteredElementCollector(doc).OfClass(typeof(ImportInstance)).Cast<ImportInstance>().Count(i => !i.IsLinked);
        }

        static readonly BuiltInParameter[] LevelParams = { BuiltInParameter.FAMILY_LEVEL_PARAM, BuiltInParameter.SCHEDULE_LEVEL_PARAM, BuiltInParameter.INSTANCE_REFERENCE_LEVEL_PARAM, BuiltInParameter.RBS_START_LEVEL_PARAM, BuiltInParameter.WALL_BASE_CONSTRAINT, BuiltInParameter.STAIRS_BASE_LEVEL_PARAM };

        static string LevelOf(Element e, Dictionary<ElementId, string> levels)
        {
            if (e.LevelId != ElementId.InvalidElementId && levels.TryGetValue(e.LevelId, out var n)) return n;
            foreach (var bp in LevelParams)
            {
                try { var p = e.get_Parameter(bp); var id = p?.AsElementId(); if (id != null && levels.TryGetValue(id, out var ln)) return ln; } catch { }
            }
            return "";
        }

        static string MaterialOf(Document doc, Element e)
        {
            try
            {
                var id = e.GetMaterialIds(false).FirstOrDefault();
                if (id == null || id == ElementId.InvalidElementId) return null;
                return doc.GetElement(id)?.Name;
            }
            catch { return null; }
        }

        /// <summary>A parameter by name on the element, then on its type; the old CA_ prefix is accepted for OB_.</summary>
        static (bool has, string value) Value(Document doc, Element e, Element type, string name, Dictionary<(ElementId, string), (bool, string, string)> typeValues)
        {
            var p = Find(e, name);
            if (p != null) return (true, Text(doc, p));
            if (type == null) return (false, null);
            var key = (type.Id, name);
            if (!typeValues.TryGetValue(key, out var v))
            {
                var tp = Find(type, name);
                v = tp != null ? (true, Text(doc, tp), name) : (false, null, null);
                typeValues[key] = v;
            }
            return (v.Item1, v.Item2);
        }

        static Parameter Find(Element e, string name)
        {
            var p = e.LookupParameter(name);
            if (p == null && name.StartsWith("OB_", StringComparison.Ordinal)) p = e.LookupParameter("CA_" + name.Substring(3));
            if (p == null && BuiltIns.TryGetValue(name, out var bips))
                foreach (var b in bips)
                    if (Enum.TryParse(b, out BuiltInParameter bp)) { try { p = e.get_Parameter(bp); } catch { } if (p != null) break; }
            return p;
        }

        /// <summary>The first parameter of the element, then its type, whose normalized name is in the list; written under its own name.</summary>
        static (bool has, string value, string name) LookUp(Document doc, Element e, Element type, List<string> anyOf, Dictionary<(ElementId, string), (bool, string, string)> typeValues)
        {
            foreach (Parameter p in e.Parameters)
                if (anyOf.Contains(SnapshotReadPlan.Norm(p.Definition?.Name))) return (true, Text(doc, p), p.Definition.Name);
            if (type == null) return (false, null, null);
            var key = (type.Id, "\u0001lookup:" + string.Join("|", anyOf));
            if (!typeValues.TryGetValue(key, out var v))
            {
                v = (false, null, null);
                foreach (Parameter p in type.Parameters)
                    if (anyOf.Contains(SnapshotReadPlan.Norm(p.Definition?.Name))) { v = (true, Text(doc, p), p.Definition.Name); break; }
                typeValues[key] = v;
            }
            return v;
        }

        /// <summary>The value as Revit shows it: AsValueString for measures, the text for strings, Yes/No for yes/no, the element's name for ids; "" when empty.</summary>
        static string Text(Document doc, Parameter p)
        {
            if (!p.HasValue) return "";
            try
            {
                switch (p.StorageType)
                {
                    case StorageType.String: return p.AsString() ?? "";
                    case StorageType.Double: return p.AsValueString() ?? "";
                    case StorageType.Integer:
                        if (IsYesNo(p)) return p.AsInteger() == 1 ? "Yes" : "No";
                        return p.AsValueString() ?? p.AsInteger().ToString();
                    case StorageType.ElementId:
                        var id = p.AsElementId();
                        if (id == null || id == ElementId.InvalidElementId) return "";
                        return doc.GetElement(id)?.Name ?? p.AsValueString() ?? "";
                }
            }
            catch { }
            return p.AsValueString() ?? "";
        }

        static bool IsYesNo(Parameter p)
        {
            try { return p.Definition.GetDataType() == SpecTypeId.Boolean.YesNo; } catch { return false; }
        }
    }
}
