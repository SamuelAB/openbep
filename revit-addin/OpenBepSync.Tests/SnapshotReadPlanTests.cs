using System.IO;
using OpenBepSync;
using Xunit;

public class SnapshotReadPlanTests
{
    static string Fixture(string name) => Path.Combine(System.AppContext.BaseDirectory, "fixtures", name);

    // The C# reader must give byte for byte what compliance/tools/read_plan.js writes from the same requirement file.
    [Theory]
    [InlineData("OpenBEP-requirements-montreal.json", "snapshot-read-plan-montreal.json")]
    [InlineData("OpenBEP-requirements-school-example.json", "snapshot-read-plan-school.json")]
    public void SameAsReadPlanJs(string requirements, string expected)
    {
        var plan = SnapshotReadPlan.FromFile(Fixture(requirements));
        Assert.Equal(File.ReadAllText(Fixture(expected)).Replace("\r\n", "\n"), plan.ToJson());
    }

    [Fact]
    public void WallsGetTheirSplitColumns()
    {
        var plan = SnapshotReadPlan.FromFile(Fixture("OpenBEP-requirements-school-example.json"));
        var walls = plan.Categories.Find(c => c.Category == "Walls");
        Assert.NotNull(walls);
        Assert.Contains("Function", walls.Parameters);
        Assert.True(walls.ElementTypes.Count > 1);
    }

    [Theory]
    [InlineData("Fire Rating", "firerating")]
    [InlineData("OB_Heat_Gain (W)", "obheatgain")]
    [InlineData("Apparent Load (connector)", "apparentload")]
    public void Normalize(string x, string n) => Assert.Equal(n, SnapshotReadPlan.Norm(x));

    [Fact]
    public void RejectsOtherFiles() => Assert.Throws<System.FormatException>(() => SnapshotReadPlan.FromJson("{\"format\":\"something\"}"));
}
