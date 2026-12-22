using System;
using System.IO;
using System.Linq;
using OpenBepSync;
using Xunit;

public class CompositionListTests
{
    [Fact]
    public void LibraryFileIsClean()
    {
        var list = CompositionList.Read(Path.Combine(AppContext.BaseDirectory, "fixtures", "compositions.csv"), out var errors);
        Assert.Empty(errors);
        Assert.Equal(36, list.Count);
        var brick = list.Single(c => c.Name == "OB_Wall_EXT_Brick90-XPS50-AVB-GypSh13-SteelStud152-GypX16_321");
        Assert.Equal("Exterior", brick.Function);
        Assert.Equal(321, brick.TotalMm);
        Assert.Equal("OB_Masonry_Brick_Red-Matte", brick.Layers[0].Material);
        Assert.All(list, c => Assert.Contains(c.Layers, l => l.ThicknessMm > 0));
    }

    const string Head = "Composition,Composition (FR),Kind,Function,Layer,Layer function,Material,Material (FR),Thickness mm,Assembly Code,Description\n";

    [Theory]
    [InlineData("OB_Wall_EXT_X_100,Mur,Wall,,1,Structure,OB_Concrete_Generic,Béton,100,B2010,d", "needs a Function")]
    [InlineData("OB_Floor_X_100,Plancher,Floor,,1,Membrane,OB_Membrane_X,Membrane,100,B1010,d", "membrane layers are 0 mm")]
    [InlineData("OB_Floor_X_120,Plancher,Floor,,1,Structure,OB_Concrete_Generic,Béton,100,B1010,d", "add up to 100 mm")]
    [InlineData("OB_Floor_X_100,Plancher,Floor,,1,Structure,Concrete 35,Béton,100,B1010,d", "does not follow OB_<Class>")]
    [InlineData("OB_Floor_X_100,Plancher,Floor,,1,Structure,OB_Stone_Granite,Granit,100,B1010,d", "12 classes")]
    [InlineData("OB_Roof_X_100,Toit,Floor,,1,Structure,OB_Concrete_Generic,Béton,100,B1010,d", "must start with OB_Floor_")]
    public void Errors(string row, string message)
    {
        CompositionList.ReadText(Head + row + "\n", out var errors);
        Assert.Contains(errors, e => e.Contains(message));
    }

    [Theory]
    [InlineData("OB_Concrete_CastInPlace_35MPa", "Concrete")]
    [InlineData("OB_Generic_Metal", "Generic")]
    [InlineData("OB_Wall_Brick", null)]
    public void MaterialClass(string name, string cls) => Assert.Equal(cls, CompositionList.MaterialClass(name));
}
