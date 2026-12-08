using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace OpenBepSync
{
    /// <summary>One requirement of the requirement file (openbep-requirements), only what the snapshot needs.</summary>
    public class SnapshotRequirement
    {
        public string Id;
        public string RevitParameter;            // null when the file has none
        public List<string> RevitParameters;     // null when the file has no list
        public List<string> ColumnNames = new List<string>();
        public string Scope;
    }

    /// <summary>One element type of the requirement file.</summary>
    public class SnapshotElementType
    {
        public string Id;
        public bool On = true;
        public List<string> CategoryNames = new List<string>();
        public List<(string name, string id, bool idGiven, string role)> RevitCategories = new List<(string, string, bool, string)>();
        public List<SnapshotRequirement> Requirements = new List<SnapshotRequirement>();
        public HashSet<string> Asked = new HashSet<string>();   // requirement ids asked at any milestone
    }

    /// <summary>One category of the read plan: the element types it can land on and the values to write.</summary>
    public class ReadPlanCategory
    {
        public string Category;
        public string RevitId;
        public bool RevitIdGiven;
        public List<string> ElementTypes = new List<string>();
        public List<string> Parameters = new List<string>();
        public List<(string requirement, List<string> anyOf)> Lookups = new List<(string, List<string>)>();
        public void AddParameter(string n) { if (!Parameters.Contains(n)) Parameters.Add(n); }
    }

    /// <summary>
    /// What a snapshot must read, worked out from the requirement file alone (compliance/SNAPSHOT.md, "Which values to write").
    /// A line-by-line port of compliance/tools/read_plan.js; OpenBepSync.Tests checks both give the same file.
    /// </summary>
    public class SnapshotReadPlan
    {
        public string PlanName;
        public string Fingerprint;
        public bool FingerprintGiven;
        public List<ReadPlanCategory> Categories = new List<ReadPlanCategory>();

        /// <summary>The requirement file's normalize rule: lowercase; remove spaces, underscores and hyphens; drop everything from the first "(".</summary>
        public static string Norm(string x)
        {
            var s = Regex.Replace((x ?? "").ToLowerInvariant(), @"[\s_\-]", "");
            int p = s.IndexOf('(');
            return p >= 0 ? s.Substring(0, p) : s;
        }

        /// <summary>The Revit parameter names a requirement is read from (snapshots_to_series.js namesFor).</summary>
        public static List<string> NamesFor(SnapshotRequirement q)
        {
            if (q.RevitParameters != null) return q.RevitParameters;
            if (q.RevitParameter == null || q.RevitParameter == "") return new List<string> { q.Id };
            if (q.ColumnNames.Contains(Norm(q.RevitParameter))) return new List<string> { q.RevitParameter };
            return new List<string> { Regex.Split(q.RevitParameter, @"\s*/\s*")[0] };
        }

        static string Category(string revitName) => Regex.Replace(revitName ?? "", @"\s+-\s+.*$", "");

        public static SnapshotReadPlan FromFile(string path) => FromJson(File.ReadAllText(path, Encoding.UTF8));

        public static SnapshotReadPlan FromJson(string json)
        {
            var F = Json.Parse(json) as IDictionary<string, object> ?? throw new FormatException("The requirement file is not a JSON object.");
            if (Json.Str(F, "format") != "openbep-requirements") throw new FormatException("This is not an OpenBEP requirement file (format openbep-requirements). Export it from the BEP Builder, step Element requirements.");
            var plan = Json.Obj(F, "plan");
            var r = new SnapshotReadPlan { PlanName = Json.Str(plan, "name"), Fingerprint = Json.Str(plan, "fingerprint"), FingerprintGiven = plan != null && plan.ContainsKey("fingerprint") };

            var types = new List<SnapshotElementType>();
            foreach (var to in Json.Arr(F, "elementTypes") ?? new List<object>())
            {
                var t = new SnapshotElementType { Id = Json.Str(to, "id"), On = !(to is IDictionary<string, object> d && d.TryGetValue("on", out var on) && on is bool b && !b) };
                t.CategoryNames = Json.Strings(to, "categoryNames");
                foreach (var c in Json.Arr(to, "revitCategories") ?? new List<object>())
                    t.RevitCategories.Add((Json.Str(c, "name"), Json.Str(c, "id"), ((IDictionary<string, object>)c).ContainsKey("id"), Json.Str(c, "role")));
                t.Requirements = ReadRequirements(Json.Arr(to, "requirements"));
                AddAsked(t.Asked, Json.Obj(to, "requiredAt"));
                types.Add(t);
            }
            // requirementGroups: extra rows for some element types (structural walls)
            foreach (var g in Json.Arr(F, "requirementGroups") ?? new List<object>())
            {
                var applies = Json.Strings(g, "appliesTo");
                var reqs = ReadRequirements(Json.Arr(g, "requirements"));
                var at = Json.Obj(g, "requiredAt");
                foreach (var t in types.Where(t => applies.Contains(t.Id)))
                {
                    t.Requirements.AddRange(reqs);
                    AddAsked(t.Asked, Json.Obj(at, t.Id));
                }
            }

            var split = Json.Arr(Json.Obj(F, "tableRule"), "split")?.FirstOrDefault();
            var splitCells = split != null ? Json.Strings(split, "cells") : new List<string>();
            var cats = new List<ReadPlanCategory>();
            foreach (var t in types)
            {
                if (!t.On) continue;
                var names = new List<string>();
                var lookups = new List<(string, List<string>)>();
                foreach (var q in t.Requirements)
                {
                    if (!t.Asked.Contains(q.Id)) continue;
                    if (q.RevitParameter == null && q.RevitParameters == null) lookups.Add((q.Id, q.ColumnNames));
                    else foreach (var n in NamesFor(q)) if (!names.Contains(n)) names.Add(n);
                }
                foreach (var c in t.RevitCategories)
                {
                    if (c.role == "part") continue;
                    var name = Category(c.name);
                    var x = cats.FirstOrDefault(k => k.Category == name);
                    if (x == null) { x = new ReadPlanCategory { Category = name, RevitId = c.id, RevitIdGiven = c.idGiven }; cats.Add(x); }
                    // only the first element type in file order takes plain rows of a category; walls are placed by revitWhere
                    var first = types.FirstOrDefault(u => u.On && u.CategoryNames.Contains(Norm(name)));
                    if (first != null && first.Id != t.Id && !(split != null && splitCells.Contains(Norm(name)))) continue;
                    x.ElementTypes.Add(t.Id);
                    foreach (var n in names) x.AddParameter(n);
                    x.Lookups.AddRange(lookups);
                }
            }
            if (split != null)
            {
                var w = cats.FirstOrDefault(k => k.Category == "Walls");
                if (w != null) foreach (var n in new[] { "Function", "Structural Usage", "Structural Material Class" }) w.AddParameter(n);
            }
            r.Categories = cats.Where(c => c.ElementTypes.Count > 0).ToList();
            return r;
        }

        static void AddAsked(HashSet<string> asked, IDictionary<string, object> requiredAt)
        {
            if (requiredAt == null) return;
            foreach (var v in requiredAt.Values) if (v is List<object> l) foreach (var id in l.OfType<string>()) asked.Add(id);
        }

        static List<SnapshotRequirement> ReadRequirements(List<object> list)
        {
            var res = new List<SnapshotRequirement>();
            foreach (var q in list ?? new List<object>())
            {
                var d = (IDictionary<string, object>)q;
                res.Add(new SnapshotRequirement
                {
                    Id = Json.Str(q, "id"),
                    RevitParameter = Json.Str(q, "revitParameter"),
                    RevitParameters = d.TryGetValue("revitParameters", out var rp) && rp is List<object> l ? l.OfType<string>().ToList() : null,
                    ColumnNames = Json.Strings(q, "columnNames"),
                    Scope = Json.Str(q, "scope")
                });
            }
            return res;
        }

        /// <summary>The read plan as compliance/tools/read_plan.js writes it (same keys, order and indentation).</summary>
        public string ToJson()
        {
            var o = new OrderedObject
            {
                ["format"] = "openbep-snapshot-read-plan",
                ["formatVersion"] = "0.1",
                ["plan"] = PlanName
            };
            if (FingerprintGiven) o["fingerprint"] = Fingerprint;
            o["categories"] = Categories.Select(c =>
            {
                var x = new OrderedObject { ["category"] = c.Category };
                if (c.RevitIdGiven) x["revitId"] = c.RevitId;
                x["elementTypes"] = c.ElementTypes;
                x["parameters"] = c.Parameters;
                x["lookups"] = c.Lookups.Select(l => new OrderedObject { ["requirement"] = l.requirement, ["anyOf"] = l.anyOf }).ToList();
                return x;
            }).ToList();
            return Json.Write(o, 1) + "\n";
        }
    }
}
