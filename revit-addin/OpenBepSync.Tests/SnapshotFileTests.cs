using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using OpenBepSync;
using Xunit;

public class SnapshotFileTests
{
    static Snapshot Sample()
    {
        var s = new Snapshot
        {
            DocumentTitle = "SCHOOL-ARCH.rvt", Role = "ARCH", RevitVersion = "2022", Workshared = true,
            PlanName = "School renovation (example)", PlanFingerprint = "ABC123", Trigger = "sync",
            Exported = new DateTimeOffset(2027, 3, 5, 15, 30, 0, TimeSpan.FromHours(-5))
        };
        s.Model.Warnings = 12;
        s.Model.Levels.Add(("1ST-FLR", 0));
        s.Model.Levels.Add(("2ND-FLR", 4200.04));
        s.Model.Grids.Add(("A", new[] { 0.0, 0, 0, 30000 }));
        s.Model.Worksets.Add("ARCH-Model");
        s.Model.Views3d.Add("OB-EXPORT-3D");
        var door = new SnapshotElement { Id = 312001, UniqueId = "u-1", Category = "Doors", CategoryId = "OST_Doors", Family = "OpenBEP_Door_Single-Flush", Type = "0915 x 2134", Level = "1ST-FLR", Workset = "ARCH-Model", Material = "OB_Wood_Oak" };
        door.Values["Mark"] = "D-101";
        door.Values["Fire Rating"] = "";
        s.Elements.Add(door);
        return s;
    }

    [Fact]
    public void WritesTheDocumentedKeysInOrder()
    {
        var o = (IDictionary<string, object>)Json.Parse(Sample().ToJson());
        Assert.Equal(new[] { "format", "formatVersion", "document", "plan", "exported", "trigger", "addin", "model", "elements" }, o.Keys.ToArray());
        Assert.Equal("openbep-model-snapshot", o["format"]);
        Assert.Equal("2027-03-05T15:30:00-05:00", o["exported"]);
        var e = (IDictionary<string, object>)((List<object>)o["elements"])[0];
        Assert.Equal(new[] { "id", "uniqueId", "category", "categoryId", "family", "type", "level", "workset", "material", "values" }, e.Keys.ToArray());
        Assert.Equal(312001.0, e["id"]);
        var v = (IDictionary<string, object>)e["values"];
        Assert.Equal("", v["Fire Rating"]);
        var levels = (List<object>)((IDictionary<string, object>)o["model"])["levels"];
        Assert.Equal(4200.0, ((IDictionary<string, object>)levels[1])["elevation"]);
    }

    [Fact]
    public void LeavesOutKeysTheElementDoesNotHave()
    {
        var s = Sample();
        s.Elements[0].Material = null; s.Elements[0].Workset = null;
        var e = (IDictionary<string, object>)((List<object>)((IDictionary<string, object>)Json.Parse(s.ToJson()))["elements"])[0];
        Assert.False(e.ContainsKey("material"));
        Assert.False(e.ContainsKey("workset"));
    }

    [Theory]
    [InlineData("SCHOOL-ARCH.rvt", "arch", "SCHOOL-ARCH__2027-03-05T1530__ARCH.snapshot.json")]
    [InlineData("My model: v2.rvt", "STRUCT", "My-model-v2__2027-03-05T1530__STRUCT.snapshot.json")]
    [InlineData("", "", "model__2027-03-05T1530__ROLE.snapshot.json")]
    public void FileName(string title, string role, string expected) =>
        Assert.Equal(expected, Snapshot.FileName(title, new DateTimeOffset(2027, 3, 5, 15, 30, 0, TimeSpan.Zero), role));

    [Fact]
    public void SettingsRoundTripAndInterval()
    {
        var s = new SnapshotSettings { RequirementFile = @"C:\p\req.json", Folder = @"C:\out", Role = "MEP", AutoOnSync = true, Minutes = 30, LastExport = new DateTimeOffset(2027, 3, 5, 10, 0, 0, TimeSpan.Zero) };
        var b = SnapshotSettings.FromJson(s.ToJson());
        Assert.Equal(s.RequirementFile, b.RequirementFile);
        Assert.Equal("MEP", b.Role);
        Assert.True(b.AutoOnSync);
        Assert.False(b.AutoOnSave);
        Assert.Equal(30, b.Minutes);
        Assert.False(b.AutoDue(s.LastExport.Value.AddMinutes(29)));
        Assert.True(b.AutoDue(s.LastExport.Value.AddMinutes(30)));
        Assert.EndsWith("model.openbep-snapshot.json", SnapshotSettings.PathFor(@"/srv/central/model.rvt"));
    }

    // A snapshot written by C# from the school read plan, for compliance/tools/snapshots_to_series.js to read (see SnapshotSeriesCheck in the README).
    [Fact]
    public void WritesASnapshotTheSeriesScriptCanRead()
    {
        var plan = SnapshotReadPlan.FromFile(Path.Combine(AppContext.BaseDirectory, "fixtures", "OpenBEP-requirements-school-example.json"));
        var s = Sample();
        s.PlanName = plan.PlanName; s.PlanFingerprint = plan.Fingerprint;
        s.Elements.Clear();
        long id = 1000;
        foreach (var c in plan.Categories)
        {
            var e = new SnapshotElement { Id = id++, UniqueId = "u" + id, Category = c.Category, CategoryId = c.RevitId, Family = "F", Type = "T", Level = "1ST-FLR" };
            foreach (var p in c.Parameters) e.Values[p] = "x" + id;
            if (c.Category == "Walls") { e.Family = "Basic Wall"; e.Values["Function"] = "Interior"; e.Values["Structural Usage"] = "Non-bearing"; }
            s.Elements.Add(e);
        }
        var json = s.ToJson();
        var outFile = Environment.GetEnvironmentVariable("OPENBEP_SNAPSHOT_OUT");
        if (!string.IsNullOrEmpty(outFile)) File.WriteAllText(outFile, json);
        Assert.Equal(plan.Categories.Count, ((List<object>)((IDictionary<string, object>)Json.Parse(json))["elements"]).Count);
    }
}
