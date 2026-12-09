using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace OpenBepSync
{
    /// <summary>One element of a snapshot (compliance/SNAPSHOT.md, openbep-model-snapshot 0.1).</summary>
    public class SnapshotElement
    {
        public long Id;
        public string UniqueId, Category, CategoryId, Family, Type, Level, Workset, Material;
        public OrderedObject Values = new OrderedObject();
    }

    /// <summary>Facts about the whole model, used by the plan's model rules.</summary>
    public class SnapshotModelFacts
    {
        public int Warnings;
        public List<long> IdenticalInstances = new List<long>();
        public List<(string name, double elevation)> Levels = new List<(string, double)>();
        public List<(string name, double[] line)> Grids = new List<(string, double[])>();
        public List<string> Worksets = new List<string>();
        public List<string> Views3d = new List<string>();
        public int InPlaceFamilies, ImportedCad;
    }

    /// <summary>A whole snapshot and how it is written. Pure C#: the Revit side (SnapshotWriter) only fills it.</summary>
    public class Snapshot
    {
        public const string Format = "openbep-model-snapshot", FormatVersion = "0.1";
        public static readonly string[] Triggers = { "manual", "sync", "save", "scheduled" };

        public string DocumentTitle, Role, RevitVersion, PlanName, PlanFingerprint, Trigger = "manual", Addin = "OpenBepSync";
        public bool Workshared;
        public DateTimeOffset Exported = DateTimeOffset.Now;
        public SnapshotModelFacts Model = new SnapshotModelFacts();
        public List<SnapshotElement> Elements = new List<SnapshotElement>();

        static double Mm(double v) => Math.Round(v, 1);

        public string ToJson()
        {
            var o = new OrderedObject
            {
                ["format"] = Format,
                ["formatVersion"] = FormatVersion,
                ["document"] = new OrderedObject { ["title"] = DocumentTitle, ["role"] = Role, ["workshared"] = Workshared, ["revitVersion"] = RevitVersion },
                ["plan"] = new OrderedObject { ["name"] = PlanName, ["fingerprint"] = PlanFingerprint },
                ["exported"] = Exported.ToString("yyyy-MM-ddTHH:mm:sszzz", CultureInfo.InvariantCulture),
                ["trigger"] = Trigger,
                ["addin"] = Addin,
                ["model"] = new OrderedObject
                {
                    ["warnings"] = Model.Warnings,
                    ["identicalInstances"] = Model.IdenticalInstances,
                    ["levels"] = Model.Levels.Select(l => new OrderedObject { ["name"] = l.name, ["elevation"] = Mm(l.elevation) }).ToList(),
                    ["grids"] = Model.Grids.Select(g => new OrderedObject { ["name"] = g.name, ["line"] = g.line.Select(Mm).ToList() }).ToList(),
                    ["worksets"] = Model.Worksets,
                    ["views3d"] = Model.Views3d,
                    ["inPlaceFamilies"] = Model.InPlaceFamilies,
                    ["importedCad"] = Model.ImportedCad
                },
                ["elements"] = Elements.Select(e =>
                {
                    var x = new OrderedObject { ["id"] = e.Id, ["uniqueId"] = e.UniqueId, ["category"] = e.Category };
                    if (e.CategoryId != null) x["categoryId"] = e.CategoryId;
                    x["family"] = e.Family ?? "";
                    x["type"] = e.Type ?? "";
                    if (e.Level != null) x["level"] = e.Level;
                    if (e.Workset != null) x["workset"] = e.Workset;
                    if (e.Material != null) x["material"] = e.Material;
                    x["values"] = e.Values;
                    return x;
                }).ToList()
            };
            return Json.Write(o, 1) + "\n";
        }

        /// <summary>&lt;document title&gt;__&lt;yyyy-MM-ddTHHmm&gt;__&lt;role&gt;.snapshot.json, safe for any file system.</summary>
        public static string FileName(string documentTitle, DateTimeOffset when, string role)
        {
            string Safe(string s) => Regex.Replace(s ?? "", @"[\\/:*?""<>|\s]+", "-").Trim('-');
            var title = Safe(Regex.Replace(documentTitle ?? "model", @"\.rvt$", "", RegexOptions.IgnoreCase));
            return $"{(title == "" ? "model" : title)}__{when:yyyy-MM-ddTHHmm}__{(Safe(role) == "" ? "ROLE" : Safe(role).ToUpperInvariant())}.snapshot.json";
        }
    }

    /// <summary>
    /// Export settings per project: the requirement file, the folder, the role code, and automatic export on save or sync.
    /// Saved as JSON beside the central model (so the whole team shares them), or in %AppData%\OpenBEP when that folder can't be written.
    /// </summary>
    public class SnapshotSettings
    {
        public string RequirementFile = "", Folder = "", Role = "";
        public bool AutoOnSync, AutoOnSave;
        public int Minutes = 60;
        public DateTimeOffset? LastExport;

        public string ToJson() => Json.Write(new OrderedObject
        {
            ["format"] = "openbep-snapshot-settings",
            ["requirementFile"] = RequirementFile,
            ["folder"] = Folder,
            ["role"] = Role,
            ["autoOnSync"] = AutoOnSync,
            ["autoOnSave"] = AutoOnSave,
            ["minutes"] = Minutes,
            ["lastExport"] = LastExport?.ToString("o", CultureInfo.InvariantCulture)
        }) + "\n";

        public static SnapshotSettings FromJson(string json)
        {
            var o = Json.Parse(json) as IDictionary<string, object>;
            var s = new SnapshotSettings();
            if (o == null) return s;
            s.RequirementFile = Json.Str(o, "requirementFile") ?? "";
            s.Folder = Json.Str(o, "folder") ?? "";
            s.Role = Json.Str(o, "role") ?? "";
            s.AutoOnSync = o.TryGetValue("autoOnSync", out var a) && a is bool ab && ab;
            s.AutoOnSave = o.TryGetValue("autoOnSave", out var b) && b is bool bb && bb;
            if (o.TryGetValue("minutes", out var m) && m is double md && md >= 1) s.Minutes = (int)md;
            if (DateTimeOffset.TryParse(Json.Str(o, "lastExport") ?? "", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t)) s.LastExport = t;
            return s;
        }

        /// <summary>True when an automatic export may run now: never more often than every Minutes.</summary>
        public bool AutoDue(DateTimeOffset now) => LastExport == null || (now - LastExport.Value).TotalMinutes >= Minutes;

        /// <summary>What is missing before an export can run, or null.</summary>
        public string Problem()
        {
            if (RequirementFile == "" || !File.Exists(RequirementFile)) return "Pick the plan's requirement file (BEP Builder, step Element requirements, Download the requirement file).";
            if (Folder == "" || !Directory.Exists(Folder)) return "Pick the folder the snapshots go to (the plan names it, usually in the project's CDE).";
            if (Role.Trim() == "") return "Type this model's role code from the plan (ARCH, STRUCT, MEP...).";
            return null;
        }

        /// <summary>The settings file for a model: beside the central model when there is one, else beside the model.</summary>
        public static string PathFor(string modelPath)
        {
            if (string.IsNullOrEmpty(modelPath)) return null;
            return Path.Combine(Path.GetDirectoryName(modelPath) ?? "", Path.GetFileNameWithoutExtension(modelPath) + ".openbep-snapshot.json");
        }

        public static string FallbackPathFor(string modelPath)
        {
            var key = Convert.ToBase64String(Encoding.UTF8.GetBytes((modelPath ?? "unsaved").ToLowerInvariant())).Replace('/', '_').Replace('+', '-').TrimEnd('=');
            if (key.Length > 80) key = key.Substring(key.Length - 80);
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "OpenBEP", "snapshot-settings", key + ".json");
        }

        public static SnapshotSettings Load(string modelPath)
        {
            foreach (var p in new[] { PathFor(modelPath), FallbackPathFor(modelPath) })
            {
                try { if (p != null && File.Exists(p)) return FromJson(File.ReadAllText(p, Encoding.UTF8)); } catch { }
            }
            return new SnapshotSettings();
        }

        /// <summary>Saves beside the model; falls back to %AppData% when that folder can't be written. Returns where it went.</summary>
        public string Save(string modelPath)
        {
            foreach (var p in new[] { PathFor(modelPath), FallbackPathFor(modelPath) })
            {
                if (p == null) continue;
                try { Directory.CreateDirectory(Path.GetDirectoryName(p)); File.WriteAllText(p, ToJson(), new UTF8Encoding(false)); return p; } catch { }
            }
            return null;
        }
    }
}
