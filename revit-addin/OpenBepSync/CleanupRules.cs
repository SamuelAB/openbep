using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;

namespace OpenBepSync
{
    /// <summary>One parameter of a loadable family, as read from the family document.</summary>
    public class FamilyParamFacts
    {
        public string Name = "";             // English name for built-ins (Cost, Manufacturer); the family's own name otherwise
        public bool BuiltIn, Shared, Instance, Reporting;
        public Guid Guid;                    // shared parameters only
        public string Formula = "";
        public bool DrivesGeometry;          // labels a dimension or array, or is tied to an element parameter
        public Dictionary<string, string> ValueByType = new Dictionary<string, string>();
    }

    /// <summary>One loadable family of the project: its types (with how many are placed) and its parameters.</summary>
    public class FamilyFacts
    {
        public string Name = "", Category = "", CategoryId = "";
        public bool Editable = true, InPlace;
        public List<(string name, int placed)> Types = new List<(string, int)>();
        public List<FamilyParamFacts> Parameters = new List<FamilyParamFacts>();
        public string ReadError;             // set when the family could not be opened
    }

    public static class CleanupAction
    {
        public const string DeleteType = "DeleteType", RemoveParameter = "RemoveParameter", MakeStatic = "MakeStatic", Empty = "Empty", Keep = "Keep", Skip = "Skip";
        public static readonly string[] All = { DeleteType, RemoveParameter, MakeStatic, Empty, Keep, Skip };
        public static bool Changes(string a) => a == DeleteType || a == RemoveParameter || a == MakeStatic || a == Empty;
    }

    /// <summary>A line of the cleanup plan: one change (or one reason for no change) to one family.</summary>
    public class CleanupLine
    {
        public bool Apply;
        public string Kind = "";      // Family, FamilyType or FamilyParameter
        public string Action = "";    // CleanupAction
        public string Family = "";
        public string Current = "";   // type or parameter name
        public string New = "";       // the fixed value for MakeStatic; "" otherwise
        public string Used = "";      // "12 placed", "3 types use it"
        public string Rule = "";
        public string Note = "";
    }

    /// <summary>What the plan lets a family keep.</summary>
    public class KeepList
    {
        /// <summary>Shared parameters the plan binds, by category id (OST_Doors).</summary>
        public Dictionary<string, HashSet<Guid>> SharedByCategory = new Dictionary<string, HashSet<Guid>>(StringComparer.OrdinalIgnoreCase);
        /// <summary>Names the plan asks per category: built-ins and shared parameters by name (OB_ and the old CA_ match).</summary>
        public Dictionary<string, HashSet<string>> NamesByCategory = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        /// <summary>Kept everywhere: parameters with a fixed job in the OpenBEP naming rules, plus the firm's own list named in the plan.</summary>
        public HashSet<string> Always = new HashSet<string>(CleanupRules.FixedJobs, StringComparer.OrdinalIgnoreCase);

        public bool Keeps(string categoryId, FamilyParamFacts p)
        {
            var name = CleanupRules.CanonicalName(p.Name);
            if (Always.Contains(name)) return true;
            if (p.Shared && SharedByCategory.TryGetValue(categoryId ?? "", out var g) && g.Contains(p.Guid)) return true;
            return NamesByCategory.TryGetValue(categoryId ?? "", out var n) && n.Contains(name);
        }

        /// <summary>From the Builder's binding list: every row, shared and built-in, under each of its category ids.</summary>
        public static KeepList FromBindingList(string text, IEnumerable<string> firmOwn = null)
        {
            var k = new KeepList();
            var rows = BindingList.ParseCsv(text);
            if (rows.Count < 2) throw new InvalidDataException("The binding list is empty.");
            var head = rows[0].Select(h => h.Trim().TrimStart('﻿')).ToList();
            int Col(string n) { int i = head.FindIndex(h => string.Equals(h, n, StringComparison.OrdinalIgnoreCase)); if (i < 0) throw new InvalidDataException("Column missing in the binding list: " + n); return i; }
            int cName = Col("Revit parameter"), cGuid = Col("GUID"), cCat = Col("Revit category ids");
            foreach (var row in rows.Skip(1))
            {
                if (row.Count <= Math.Max(cCat, Math.Max(cName, cGuid))) continue;
                var name = CleanupRules.CanonicalName(row[cName].Trim());
                Guid.TryParse(row[cGuid], out var g);
                foreach (var id in row[cCat].Split(new[] { ';' }, StringSplitOptions.RemoveEmptyEntries).Select(x => x.Trim()))
                {
                    if (!k.NamesByCategory.TryGetValue(id, out var n)) k.NamesByCategory[id] = n = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    n.Add(name);
                    foreach (var part in name.Split('/').Select(x => x.Trim()).Where(x => x != "")) n.Add(part);   // "Phase Created / Phase Demolished"
                    if (g != Guid.Empty)
                    {
                        if (!k.SharedByCategory.TryGetValue(id, out var s)) k.SharedByCategory[id] = s = new HashSet<Guid>();
                        s.Add(g);
                    }
                }
            }
            foreach (var f in firmOwn ?? Enumerable.Empty<string>()) if (!string.IsNullOrWhiteSpace(f)) k.Always.Add(f.Trim());
            return k;
        }
    }

    /// <summary>
    /// Clean up families: decides, family by family, which types to delete and which parameters to remove, freeze or
    /// empty so a family keeps only what the plan's approved BIM uses need. Pure C#: FamilyCleanup reads the families
    /// and applies the ticked lines. Defaults are the recommendations of the December 2026 proposal, until Sam decides.
    /// </summary>
    public static class CleanupRules
    {
        /// <summary>Parameters with a fixed job in the naming rules: never removed.</summary>
        public static readonly string[] FixedJobs = { "Mark", "Type Mark", "Description", "Type Comments", "Assembly Code", "Keynote", "OmniClass Number", "OmniClass Title", "Type Name", "Family Name" };

        /// <summary>Built-in data parameters that are emptied (not removable) when the plan doesn't ask them: a value nobody vouches for is worse than a blank.</summary>
        public static readonly string[] EmptiedBuiltIns = { "Cost", "URL", "Manufacturer", "Model" };

        /// <summary>OB_ and the old CA_ prefix are the same parameter.</summary>
        public static string CanonicalName(string n) => n != null && n.StartsWith("CA_", StringComparison.Ordinal) ? "OB_" + n.Substring(3) : (n ?? "");

        public static List<CleanupLine> Plan(FamilyFacts f, KeepList keep)
        {
            var lines = new List<CleanupLine>();
            CleanupLine L(string kind, string action, string current, string rule, string note = "", string used = "", string nv = "") =>
                new CleanupLine { Apply = CleanupAction.Changes(action), Kind = kind, Action = action, Family = f.Name, Current = current, New = nv, Used = used, Rule = rule, Note = note };

            if (f.InPlace) { lines.Add(L("Family", CleanupAction.Skip, f.Name, "In-place families can't be opened by an add-in", "Rebuild it as a loadable family if the plan needs it.")); return lines; }
            if (!f.Editable) { lines.Add(L("Family", CleanupAction.Skip, f.Name, "Revit says this family can't be edited")); return lines; }
            if (f.ReadError != null) { lines.Add(L("Family", CleanupAction.Skip, f.Name, "Could not open the family", f.ReadError)); return lines; }
            int placed = f.Types.Sum(t => t.placed);
            if (placed == 0) { lines.Add(L("Family", CleanupAction.Skip, f.Name, "Nothing placed", "Remove it with Revit's Purge Unused.", "0 placed")); return lines; }

            // 1. Types nobody placed.
            var used = f.Types.Where(t => t.placed > 0).Select(t => t.name).ToList();
            foreach (var t in f.Types)
                lines.Add(t.placed > 0
                    ? L("FamilyType", CleanupAction.Keep, t.name, "Placed in the model", used: t.placed + " placed")
                    : L("FamilyType", CleanupAction.DeleteType, t.name, "Placed nowhere", used: "0 placed"));

            // 2. Parameters.
            foreach (var p in f.Parameters.OrderBy(p => p.BuiltIn).ThenBy(p => p.Name, StringComparer.OrdinalIgnoreCase))
            {
                var vals = used.Select(t => p.ValueByType.TryGetValue(t, out var v) ? v ?? "" : "").ToList();
                var distinct = vals.Distinct().ToList();
                string usedText = used.Count == 1 ? "1 type left" : used.Count + " types left";
                if (p.BuiltIn)
                {
                    if (keep.Keeps(f.CategoryId, p)) continue;   // nothing to say about built-ins the plan asks
                    if (EmptiedBuiltIns.Contains(p.Name, StringComparer.OrdinalIgnoreCase) && vals.Any(v => v != ""))
                        lines.Add(L("FamilyParameter", CleanupAction.Empty, p.Name, $"Built-in; the plan doesn't ask it for {Cat(f)}", "Built-in parameters can't be removed, only emptied.", usedText));
                    continue;
                }
                if (keep.Keeps(f.CategoryId, p)) { lines.Add(L("FamilyParameter", CleanupAction.Keep, p.Name, p.Shared ? "In the plan" : "Kept everywhere (fixed job or firm list)", used: usedText)); continue; }
                if (p.Reporting) { lines.Add(L("FamilyParameter", CleanupAction.Keep, p.Name, "Reporting parameter (measures the geometry)", "Not in the plan: remove it by hand if nothing reads it.", usedText)); continue; }
                if (p.DrivesGeometry && distinct.Count > 1)
                {
                    lines.Add(L("FamilyParameter", CleanupAction.Keep, p.Name, $"Drives the shape and differs between the {used.Count} types still used", "Not in the plan. " + string.Join(" / ", distinct.Take(4)), usedText));
                    continue;
                }
                var note = p.Formula != "" ? "Formula: " + p.Formula : "";
                var feeds = f.Parameters.Where(o => o != p && o.Formula != "" && FormulaUses(o.Formula, p.Name)).Select(o => o.Name).ToList();
                if (feeds.Count > 0) note = (note + " Used in the formula of " + string.Join(", ", feeds) + ", which keep their current values.").Trim();
                if (p.DrivesGeometry)
                    lines.Add(L("FamilyParameter", CleanupAction.MakeStatic, p.Name, $"Not in the plan for {Cat(f)}; drives the shape with one value", note, usedText, distinct.FirstOrDefault() ?? ""));
                else
                    lines.Add(L("FamilyParameter", CleanupAction.RemoveParameter, p.Name, $"Not in the plan for {Cat(f)}", note, usedText));
            }
            return lines;
        }

        static string Cat(FamilyFacts f) => f.Category != "" ? f.Category : f.CategoryId;

        /// <summary>True when a formula names the parameter (as a whole word; Revit names may hold spaces).</summary>
        public static bool FormulaUses(string formula, string name)
        {
            int i = 0;
            while ((i = formula.IndexOf(name, i, StringComparison.Ordinal)) >= 0)
            {
                bool before = i == 0 || !IsNameChar(formula[i - 1]);
                int end = i + name.Length;
                bool after = end >= formula.Length || !IsNameChar(formula[end]);
                if (before && after) return true;
                i = end;
            }
            return false;
        }

        static bool IsNameChar(char c) => char.IsLetterOrDigit(c) || c == '_';

        /// <summary>Counts per family for the top of the window: types and parameters before and after.</summary>
        public static string Summary(FamilyFacts f, IEnumerable<CleanupLine> lines)
        {
            var l = lines.Where(x => x.Family == f.Name).ToList();
            int typesAfter = f.Types.Count - l.Count(x => x.Apply && x.Action == CleanupAction.DeleteType);
            int own = f.Parameters.Count(p => !p.BuiltIn);
            int ownAfter = own - l.Count(x => x.Apply && (x.Action == CleanupAction.RemoveParameter || x.Action == CleanupAction.MakeStatic));
            return $"{f.Name}: types {f.Types.Count} > {typesAfter}, parameters {own} > {ownAfter}";
        }

        // ---- plan file: the same columns as the Set up project plan ----
        public static readonly string[] PlanColumns = { "Kind", "Action", "Element", "Current name", "New name", "Rule", "Note" };

        public static string WritePlanText(IEnumerable<CleanupLine> lines)
        {
            var b = new StringBuilder();
            b.AppendLine(string.Join(",", PlanColumns));
            foreach (var l in lines.Where(x => x.Apply || !CleanupAction.Changes(x.Action)))
                b.AppendLine(string.Join(",", new[] { l.Kind, l.Apply || !CleanupAction.Changes(l.Action) ? l.Action : CleanupAction.Keep, l.Family, l.Current, l.New, l.Rule, l.Note }.Select(Csv)));
            return b.ToString();
        }

        static string Csv(string s) => (s ?? "").IndexOfAny(new[] { ',', '"', '\n', '\r' }) >= 0 ? "\"" + s.Replace("\"", "\"\"") + "\"" : (s ?? "");

        /// <summary>Reads a plan back (written here, by an AI, or edited in a spreadsheet). Unknown actions are warned and skipped.</summary>
        public static List<CleanupLine> ReadPlanText(string text, out List<string> warnings)
        {
            warnings = new List<string>();
            var rows = BindingList.ParseCsv(text);
            var res = new List<CleanupLine>();
            if (rows.Count == 0) return res;
            var head = rows[0].Select(h => h.Trim().TrimStart('﻿')).ToList();
            int C(string n) => head.FindIndex(h => string.Equals(h, n, StringComparison.OrdinalIgnoreCase));
            int ck = C("Kind"), ca = C("Action"), ce = C("Element"), cc = C("Current name"), cn = C("New name"), cr = C("Rule"), cno = C("Note");
            if (ca < 0 || ce < 0 || cc < 0) { warnings.Add("The plan needs the columns Action, Element and Current name."); return res; }
            string Get(List<string> r, int i) => i >= 0 && i < r.Count ? r[i].Trim() : "";
            for (int i = 1; i < rows.Count; i++)
            {
                var r = rows[i];
                if (r.All(x => x.Trim() == "")) continue;
                var a = CleanupAction.All.FirstOrDefault(x => string.Equals(x, Get(r, ca), StringComparison.OrdinalIgnoreCase));
                if (a == null) { warnings.Add($"Line {i + 1}: unknown action '{Get(r, ca)}'"); continue; }
                res.Add(new CleanupLine { Apply = CleanupAction.Changes(a), Kind = Get(r, ck), Action = a, Family = Get(r, ce), Current = Get(r, cc), New = Get(r, cn), Rule = Get(r, cr), Note = Get(r, cno) });
            }
            return res;
        }
    }
}
