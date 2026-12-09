using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace OpenBepSync
{
    /// <summary>One layer of a composition, outside to inside (walls) or top to bottom (floors, roofs, ceilings).</summary>
    public class CompositionLayer
    {
        public int Order;
        public string Function = "";      // Revit MaterialFunctionAssignment name: Structure, Substrate, Insulation, Finish1, Finish2, Membrane
        public string Material = "", MaterialFr = "";
        public double ThicknessMm;
    }

    /// <summary>One wall, floor, roof or ceiling type of library/compositions.csv.</summary>
    public class Composition
    {
        public string Name = "", NameFr = "", Kind = "", Function = "", AssemblyCode = "", Description = "";
        public List<CompositionLayer> Layers = new List<CompositionLayer>();
        public double TotalMm => Layers.Sum(l => l.ThicknessMm);
    }

    /// <summary>Reads and checks library/compositions.csv (the same rules as library/check_library.py). No Revit needed.</summary>
    public static class CompositionList
    {
        public static readonly string[] Kinds = { "Wall", "Floor", "Roof", "Ceiling" };
        public static readonly string[] WallFunctions = { "Exterior", "Interior", "Foundation", "Retaining", "Soffit", "Core-shaft" };
        public static readonly string[] LayerFunctions = { "Structure", "Substrate", "Insulation", "Finish1", "Finish2", "Membrane" };
        public static readonly string[] MaterialClasses = { "Concrete", "Masonry", "Metal", "Wood", "Gypsum", "Insulation", "Membrane", "Glass", "Finish", "Plastic", "Earth", "Generic" };

        /// <summary>The class of an OB_ material name (OB_Concrete_CastInPlace_35MPa: Concrete), or null when the name doesn't follow the rule.</summary>
        public static string MaterialClass(string name)
        {
            var m = Regex.Match(name ?? "", @"^OB_([A-Za-z]+)_[A-Za-z0-9-]+(_[A-Za-z0-9-]+)?$");
            return m.Success && MaterialClasses.Contains(m.Groups[1].Value) ? m.Groups[1].Value : null;
        }

        public static List<Composition> Read(string path, out List<string> errors) => ReadText(File.ReadAllText(path, Encoding.UTF8), out errors);

        public static List<Composition> ReadText(string text, out List<string> errors)
        {
            errors = new List<string>();
            var rows = BindingList.ParseCsv(text);
            var res = new List<Composition>();
            if (rows.Count < 2) { errors.Add("compositions.csv is empty"); return res; }
            var head = rows[0].Select(h => h.Trim().TrimStart('﻿')).ToList();
            var cols = new[] { "Composition", "Composition (FR)", "Kind", "Function", "Layer", "Layer function", "Material", "Material (FR)", "Thickness mm", "Assembly Code", "Description" };
            var c = cols.ToDictionary(n => n, n => head.IndexOf(n));
            foreach (var kv in c.Where(kv => kv.Value < 0)) errors.Add("column missing: " + kv.Key);
            if (errors.Count > 0) return res;
            for (int i = 1; i < rows.Count; i++)
            {
                var r = rows[i];
                if (r.All(x => x.Trim() == "")) continue;
                string G(string n) => c[n] < r.Count ? r[c[n]].Trim() : "";
                int line = i + 1;
                var name = G("Composition");
                var comp = res.FirstOrDefault(x => x.Name == name);
                if (comp == null)
                {
                    comp = new Composition { Name = name, NameFr = G("Composition (FR)"), Kind = G("Kind"), Function = G("Function"), AssemblyCode = G("Assembly Code"), Description = G("Description") };
                    res.Add(comp);
                    if (!Regex.IsMatch(name, @"^OB_(Wall|Floor|Roof|Ceiling)_[A-Za-z0-9-]+(_[A-Za-z0-9-]+)*_\d+$")) errors.Add($"row {line}: name \"{name}\" does not follow OB_<Kind>_<...>_<total mm>");
                    if (!Kinds.Contains(comp.Kind)) errors.Add($"row {line}: unknown kind \"{comp.Kind}\"");
                    if (comp.Kind == "Wall" && !WallFunctions.Contains(comp.Function)) errors.Add($"row {line}: a wall needs a Function ({string.Join(", ", WallFunctions)})");
                    if (comp.Kind != "Wall" && comp.Function != "") errors.Add($"row {line}: only walls have a Function");
                    if (!name.StartsWith("OB_" + comp.Kind + "_")) errors.Add($"row {line}: the name must start with OB_{comp.Kind}_");
                    if (comp.NameFr == "") errors.Add($"row {line}: French name missing");
                }
                else
                {
                    foreach (var (k, v) in new[] { ("Composition (FR)", comp.NameFr), ("Kind", comp.Kind), ("Function", comp.Function), ("Assembly Code", comp.AssemblyCode), ("Description", comp.Description) })
                        if (G(k) != v) errors.Add($"row {line}: {k} differs from the first row of {name}");
                }
                var layer = new CompositionLayer { Function = G("Layer function"), Material = G("Material"), MaterialFr = G("Material (FR)") };
                if (!int.TryParse(G("Layer"), out layer.Order)) errors.Add($"row {line}: Layer must be a whole number");
                if (!double.TryParse(G("Thickness mm"), NumberStyles.Float, CultureInfo.InvariantCulture, out layer.ThicknessMm) || layer.ThicknessMm < 0) errors.Add($"row {line}: Thickness mm must be a number, 0 or more");
                if (!LayerFunctions.Contains(layer.Function)) errors.Add($"row {line}: unknown layer function \"{layer.Function}\"");
                if (layer.Function == "Membrane" && layer.ThicknessMm != 0) errors.Add($"row {line}: Revit membrane layers are 0 mm thick");
                if (layer.Function != "Membrane" && layer.ThicknessMm <= 0) errors.Add($"row {line}: only membrane layers can be 0 mm");
                if (MaterialClass(layer.Material) == null) errors.Add($"row {line}: material \"{layer.Material}\" does not follow OB_<Class>_<Material>_<Detail> with one of the 12 classes");
                if (layer.MaterialFr == "") errors.Add($"row {line}: French material name missing");
                if (comp.Layers.Any(l => l.Order == layer.Order)) errors.Add($"row {line}: layer {layer.Order} appears twice in {name}");
                comp.Layers.Add(layer);
            }
            foreach (var comp in res)
            {
                comp.Layers = comp.Layers.OrderBy(l => l.Order).ToList();
                var m = Regex.Match(comp.Name, @"_(\d+)$");
                if (m.Success && Math.Abs(int.Parse(m.Groups[1].Value) - comp.TotalMm) > 0.5) errors.Add($"{comp.Name}: the name says {m.Groups[1].Value} mm but the layers add up to {comp.TotalMm:0} mm");
                if (comp.Layers.All(l => l.Function == "Membrane")) errors.Add($"{comp.Name}: needs at least one layer with a thickness");
            }
            // one French name per material
            foreach (var g in res.SelectMany(x => x.Layers).GroupBy(l => l.Material))
                if (g.Select(l => l.MaterialFr).Distinct().Count() > 1) errors.Add($"{g.Key}: more than one French name ({string.Join(" / ", g.Select(l => l.MaterialFr).Distinct())})");
            return res;
        }
    }
}
