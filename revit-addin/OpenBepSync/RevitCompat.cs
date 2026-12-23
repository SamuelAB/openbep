using Autodesk.Revit.DB;

namespace OpenBepSync
{
    /// <summary>
    /// The few Revit API names that differ between the versions the add-in builds for (2022 to 2027).
    /// The csproj sets REVIT2024_OR_GREATER and REVIT2026_OR_GREATER from RevitVersion.
    /// </summary>
    internal static class RevitCompat
    {
        /// <summary>An element id as a number. ElementId.IntegerValue was removed in Revit 2026; Value (64-bit) exists from 2024.</summary>
        public static long IdValue(this ElementId id)
        {
#if REVIT2024_OR_GREATER
            return id.Value;
#else
            return id.IntegerValue;
#endif
        }

        /// <summary>The type parameter shown as "Assembly Code" (UniFormat). Renamed UNIFORMAT_CODE to ASSEMBLY_CODE in Revit 2026.</summary>
        public static BuiltInParameter AssemblyCode =>
#if REVIT2026_OR_GREATER
            BuiltInParameter.ASSEMBLY_CODE;
#else
            BuiltInParameter.UNIFORMAT_CODE;
#endif
    }
}
