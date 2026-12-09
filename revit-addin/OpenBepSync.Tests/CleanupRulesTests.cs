using System;
using System.IO;
using System.Linq;
using OpenBepSync;
using Xunit;

public class CleanupRulesTests
{
    static KeepList School() => KeepList.FromBindingList(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "fixtures", "OpenBEP-parameter-bindings-school-example.csv")));

    static FamilyParamFacts P(string name, bool geometry = false, string formula = "", params (string type, string value)[] values)
    {
        var p = new FamilyParamFacts { Name = name, DrivesGeometry = geometry, Formula = formula };
        foreach (var (t, v) in values) p.ValueByType[t] = v;
        return p;
    }

    // A manufacturer sofa: 48 types, one used; a cushion length driven by a formula, a fabric grade, Cost filled in.
    static FamilyFacts Sofa()
    {
        var f = new FamilyFacts { Name = "Sofa_Lounge_3Seat", Category = "Furniture", CategoryId = "OST_Furniture" };
        f.Types.Add(("1830", 12));
        for (int i = 0; i < 47; i++) f.Types.Add(("L" + (1900 + 10 * i), 0));
        f.Parameters.Add(P("Overall Length", true, "", ("1830", "1830"), ("L1900", "1900")));
        f.Parameters.Add(P("Cushion Length", true, "Overall Length / 3", ("1830", "610")));
        f.Parameters.Add(P("Fabric_Grade", false, "", ("1830", "C")));
        f.Parameters.Add(P("Mark"));
        f.Parameters.Add(new FamilyParamFacts { Name = "Cost", BuiltIn = true, ValueByType = { ["1830"] = "1250.00" } });
        return f;
    }

    [Fact]
    public void SofaKeepsOnlyWhatThePlanAsks()
    {
        var lines = CleanupRules.Plan(Sofa(), School());
        Assert.Equal(47, lines.Count(l => l.Action == CleanupAction.DeleteType));
        Assert.Contains(lines, l => l.Action == CleanupAction.Keep && l.Current == "1830");
        var cushion = lines.Single(l => l.Current == "Cushion Length");
        Assert.Equal(CleanupAction.MakeStatic, cushion.Action);
        Assert.Equal("610", cushion.New);
        Assert.Equal(CleanupAction.MakeStatic, lines.Single(l => l.Current == "Overall Length").Action);   // one type left: one value
        Assert.Contains("Cushion Length", lines.Single(l => l.Current == "Overall Length").Note);       // its formula reads it
        Assert.Equal(CleanupAction.RemoveParameter, lines.Single(l => l.Current == "Fabric_Grade").Action);
        Assert.Equal(CleanupAction.Keep, lines.Single(l => l.Current == "Mark").Action);
        Assert.True(lines.Where(l => CleanupAction.Changes(l.Action)).All(l => l.Apply));
    }

    [Fact]
    public void CostIsEmptiedWhenThePlanDoesNotAskIt()
    {
        var keep = new KeepList();   // a plan that asks nothing of furniture
        var cost = CleanupRules.Plan(Sofa(), keep).Single(l => l.Current == "Cost");
        Assert.Equal(CleanupAction.Empty, cost.Action);
    }

    [Fact]
    public void TwoUsedTypesKeepTheSizeThatDiffers()
    {
        var f = Sofa();
        f.Types[1] = ("L1900", 3);
        var lines = CleanupRules.Plan(f, School());
        Assert.Equal(CleanupAction.Keep, lines.Single(l => l.Current == "Overall Length").Action);
        Assert.Equal(46, lines.Count(l => l.Action == CleanupAction.DeleteType));
    }

    [Fact]
    public void PlanParametersAreKeptByGuidAndOldPrefix()
    {
        var keep = School();
        var any = keep.SharedByCategory.First(kv => kv.Value.Count > 0);
        var f = new FamilyFacts { Name = "X", CategoryId = any.Key };
        f.Types.Add(("A", 1));
        f.Parameters.Add(new FamilyParamFacts { Name = "Some_Name", Shared = true, Guid = any.Value.First() });
        var ob = keep.NamesByCategory[any.Key].First(n => n.StartsWith("OB_"));
        f.Parameters.Add(new FamilyParamFacts { Name = "CA_" + ob.Substring(3) });
        var lines = CleanupRules.Plan(f, keep);
        Assert.All(lines.Where(l => l.Kind == "FamilyParameter"), l => Assert.Equal(CleanupAction.Keep, l.Action));
    }

    [Fact]
    public void FirmListIsKept()
    {
        var keep = KeepList.FromBindingList(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "fixtures", "OpenBEP-parameter-bindings-school-example.csv")), new[] { "Fabric_Grade" });
        Assert.Equal(CleanupAction.Keep, CleanupRules.Plan(Sofa(), keep).Single(l => l.Current == "Fabric_Grade").Action);
    }

    [Theory]
    [InlineData(true, false, 1, "In-place")]
    [InlineData(false, false, 0, "Nothing placed")]
    [InlineData(false, true, 1, "can't be edited")]
    public void SkippedFamilies(bool inPlace, bool notEditable, int placed, string why)
    {
        var f = new FamilyFacts { Name = "F", InPlace = inPlace, Editable = !notEditable };
        f.Types.Add(("A", placed));
        var l = Assert.Single(CleanupRules.Plan(f, new KeepList()));
        Assert.Equal(CleanupAction.Skip, l.Action);
        Assert.Contains(why, l.Rule);
    }

    [Theory]
    [InlineData("Overall Length / 3", "Overall Length", true)]
    [InlineData("Overall Length2 / 3", "Overall Length", false)]
    [InlineData("if(W > 900 mm, W, 900 mm)", "W", true)]
    public void Formula(string formula, string name, bool uses) => Assert.Equal(uses, CleanupRules.FormulaUses(formula, name));

    [Fact]
    public void PlanFileRoundTrip()
    {
        var lines = CleanupRules.Plan(Sofa(), School());
        lines.First(l => l.Action == CleanupAction.DeleteType).Apply = false;   // a person unticks one
        var back = CleanupRules.ReadPlanText(CleanupRules.WritePlanText(lines), out var w);
        Assert.Empty(w);
        Assert.Equal(46, back.Count(l => l.Action == CleanupAction.DeleteType));
        Assert.Equal("610", back.Single(l => l.Current == "Cushion Length").New);
        Assert.Contains("Sofa_Lounge_3Seat: types 48 > 2", CleanupRules.Summary(Sofa(), lines));
    }
}
