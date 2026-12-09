using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel;
using System.IO;
using System.Linq;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Media;
using Document = Autodesk.Revit.DB.Document;
using TaskDialog = Autodesk.Revit.UI.TaskDialog;
using TaskDialogCommonButtons = Autodesk.Revit.UI.TaskDialogCommonButtons;
using TaskDialogResult = Autodesk.Revit.UI.TaskDialogResult;

namespace OpenBepSync
{
    /// <summary>A line of the cleanup plan in the grid.</summary>
    public class CleanupRow : INotifyPropertyChanged
    {
        public CleanupLine Line;
        public bool Apply { get => Line.Apply; set { Line.Apply = value && CanApply; On(nameof(Apply)); } }
        public bool CanApply => CleanupAction.Changes(Line.Action);
        public string Family => Line.Family;
        public string Kind => Line.Kind == "FamilyType" ? "Type" : Line.Kind == "FamilyParameter" ? "Parameter" : Line.Kind;
        public string Action => Line.Action == CleanupAction.DeleteType ? "Delete type" : Line.Action == CleanupAction.RemoveParameter ? "Remove" :
                                Line.Action == CleanupAction.MakeStatic ? "Make static" : Line.Action;
        public string Current => Line.Current;
        public string New => Line.Action == CleanupAction.MakeStatic ? Line.New + " (fixed)" : Line.Action == CleanupAction.Empty ? "blank" : CleanupAction.Changes(Line.Action) ? "gone" : "";
        public string Used => Line.Used;
        public string Rule => Line.Rule;
        public string Note => Line.Note;
        public Brush Colour => !CanApply ? Brushes.Gray : Line.Note != "" ? Brushes.DarkOrange : Brushes.Black;
        void On(string n) => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(n));
        public event PropertyChangedEventHandler PropertyChanged;
    }

    /// <summary>
    /// Clean up families: pick the plan's binding list, read the families, review every type to delete and every
    /// parameter to remove, freeze or empty, then run. Each family's original .rfa is saved first, because a family
    /// edit can't be undone with one Undo once the project is saved.
    /// </summary>
    public class CleanupWindow : Window
    {
        readonly Document doc;
        List<FamilyFacts> facts = new List<FamilyFacts>();
        readonly ObservableCollection<CleanupRow> rows = new ObservableCollection<CleanupRow>();
        readonly ICollectionView view;
        readonly TextBox bindings = new TextBox { Margin = new Thickness(0, 0, 6, 0) };
        readonly TextBox firm = new TextBox { Margin = new Thickness(0, 0, 6, 0), ToolTip = "Your firm's own parameters the plan allows, separated by commas: they are kept everywhere." };
        readonly ComboBox show = new ComboBox { Width = 190, Margin = new Thickness(0, 0, 14, 0) };
        readonly DataGrid grid = new DataGrid();
        readonly ListBox summary = new ListBox { Height = 110, Margin = new Thickness(0, 8, 0, 8) };
        readonly TextBlock status = new TextBlock { VerticalAlignment = VerticalAlignment.Center, TextWrapping = TextWrapping.Wrap };
        static readonly string[] Shows = { "Changes only", "Everything", "Types", "Parameters", "Kept and skipped" };

        public CleanupWindow(Document doc)
        {
            this.doc = doc;
            Title = "OpenBEP: clean up families";
            Width = 1300; Height = 880; MinWidth = 900; MinHeight = 560;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            FontSize = 13;

            foreach (var s in Shows) show.Items.Add(s);
            show.SelectedIndex = 0;
            view = CollectionViewSource.GetDefaultView(rows);
            view.Filter = o =>
            {
                var r = (CleanupRow)o;
                switch (show.SelectedIndex)
                {
                    case 0: return r.CanApply;
                    case 2: return r.Line.Kind == "FamilyType";
                    case 3: return r.Line.Kind == "FamilyParameter";
                    case 4: return !r.CanApply;
                    default: return true;
                }
            };
            show.SelectionChanged += (s, e) => view.Refresh();

            grid.AutoGenerateColumns = false;
            grid.CanUserAddRows = false;
            grid.ItemsSource = view;
            grid.HeadersVisibility = DataGridHeadersVisibility.Column;
            var tick = new DataGridCheckBoxColumn { Header = "Do", Binding = new Binding("Apply") { UpdateSourceTrigger = UpdateSourceTrigger.PropertyChanged }, Width = new DataGridLength(40) };
            tick.ElementStyle = new Style(typeof(CheckBox)) { Setters = { new Setter(IsEnabledProperty, new Binding("CanApply")) } };
            grid.Columns.Add(tick);
            grid.Columns.Add(Text("Family", "Family", 1.6));
            grid.Columns.Add(Text("Kind", "Kind", 0.6));
            grid.Columns.Add(Text("Change", "Action", 0.8));
            grid.Columns.Add(Text("Old", "Current", 1.4));
            grid.Columns.Add(Text("New", "New", 0.9));
            grid.Columns.Add(Text("Used by", "Used", 0.8));
            grid.Columns.Add(Text("Why", "Rule", 2));
            grid.Columns.Add(Text("Note", "Note", 2));
            grid.RowStyle = new Style(typeof(DataGridRow)) { Setters = { new Setter(ForegroundProperty, new Binding("Colour")) } };

            var p = new DockPanel { Margin = new Thickness(12) };
            var top = new StackPanel();
            top.Children.Add(new TextBlock { TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 0, 0, 8),
                Text = "Keeps in each family only the parameters the plan's approved BIM uses need (the binding list from the BEP Builder), deletes the types nobody placed, " +
                       "and freezes sizes that no longer change. Nothing changes until you press Run. Built-in parameters can't be removed, only emptied; in-place families are skipped." });
            top.Children.Add(Row("Binding list (BEP Builder, step Element requirements)", bindings, "Browse…", () =>
            {
                var d = new Microsoft.Win32.OpenFileDialog { Filter = "OpenBEP binding list (*.csv)|*.csv" };
                if (d.ShowDialog() == true) bindings.Text = d.FileName;
            }));
            top.Children.Add(Row("Firm's own parameters the plan allows (optional, commas)", firm, null, null));
            var bar = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 8, 0, 0) };
            bar.Children.Add(Button("Read families", ReadFamilies));
            bar.Children.Add(new TextBlock { Text = "Show", VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(14, 0, 6, 0) });
            bar.Children.Add(show);
            bar.Children.Add(Button("Tick all shown", () => { foreach (CleanupRow r in view) r.Apply = true; Refresh(); }));
            bar.Children.Add(Button("Untick all shown", () => { foreach (CleanupRow r in view) r.Apply = false; Refresh(); }));
            bar.Children.Add(Button("Export plan…", ExportPlan));
            bar.Children.Add(Button("Import plan…", ImportPlan));
            top.Children.Add(bar);
            top.Children.Add(summary);
            DockPanel.SetDock(top, Dock.Top);
            p.Children.Add(top);

            var bottom = new DockPanel { Margin = new Thickness(0, 10, 0, 0) };
            var run = new Button { Content = "Run", Padding = new Thickness(18, 4, 18, 4), Margin = new Thickness(8, 0, 8, 0), IsDefault = true };
            run.Click += (s, e) => Run();
            var close = new Button { Content = "Close", Padding = new Thickness(14, 4, 14, 4), IsCancel = true };
            DockPanel.SetDock(close, Dock.Right); DockPanel.SetDock(run, Dock.Right);
            bottom.Children.Add(close); bottom.Children.Add(run); bottom.Children.Add(status);
            DockPanel.SetDock(bottom, Dock.Bottom);
            p.Children.Add(bottom);
            p.Children.Add(grid);
            Content = p;
            status.Text = "Pick the binding list, then Read families. Reading opens each family in the background; a large model takes a few minutes.";
        }

        static DataGridTextColumn Text(string header, string path, double w) =>
            new DataGridTextColumn { Header = header, Binding = new Binding(path) { Mode = BindingMode.OneWay }, Width = new DataGridLength(w, DataGridLengthUnitType.Star), IsReadOnly = true,
                ElementStyle = new Style(typeof(TextBlock)) { Setters = { new Setter(TextBlock.TextWrappingProperty, TextWrapping.Wrap) } } };

        static Button Button(string text, Action click)
        {
            var b = new Button { Content = text, Padding = new Thickness(10, 3, 10, 3), Margin = new Thickness(0, 0, 6, 0) };
            b.Click += (s, e) => click();
            return b;
        }

        static UIElement Row(string label, TextBox box, string button, Action click)
        {
            var sp = new StackPanel { Margin = new Thickness(0, 4, 0, 0) };
            sp.Children.Add(new TextBlock { Text = label, FontWeight = FontWeights.SemiBold, Margin = new Thickness(0, 0, 0, 2) });
            var g = new Grid();
            g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            g.Children.Add(box);
            if (button != null) { var b = Button(button, click); Grid.SetColumn(b, 1); g.Children.Add(b); }
            sp.Children.Add(g);
            return sp;
        }

        KeepList Keep()
        {
            var path = bindings.Text.Trim();
            if (path == "" || !File.Exists(path)) throw new InvalidOperationException("Pick the plan's binding list first.");
            return KeepList.FromBindingList(File.ReadAllText(path, Encoding.UTF8), firm.Text.Split(','));
        }

        void ReadFamilies()
        {
            try
            {
                var keep = Keep();
                Cursor = System.Windows.Input.Cursors.Wait;
                facts = FamilyCleanup.Read(doc);
                rows.Clear();
                foreach (var f in facts) foreach (var l in CleanupRules.Plan(f, keep)) rows.Add(new CleanupRow { Line = l });
                Refresh();
            }
            catch (Exception ex) { status.Text = ex.Message; }
            finally { Cursor = null; }
        }

        void Refresh()
        {
            var lines = rows.Select(r => r.Line).ToList();
            summary.Items.Clear();
            foreach (var f in facts.Where(f => lines.Any(l => l.Family == f.Name && CleanupAction.Changes(l.Action))))
                summary.Items.Add(CleanupRules.Summary(f, lines));
            int n = lines.Count(l => l.Apply);
            status.Text = $"{facts.Count} families read; {n} changes ticked in {lines.Where(l => l.Apply).Select(l => l.Family).Distinct().Count()} families " +
                          $"({lines.Count(l => l.Apply && l.Action == CleanupAction.DeleteType)} types, {lines.Count(l => l.Apply && l.Action == CleanupAction.RemoveParameter)} parameters removed, " +
                          $"{lines.Count(l => l.Apply && l.Action == CleanupAction.MakeStatic)} made static, {lines.Count(l => l.Apply && l.Action == CleanupAction.Empty)} emptied); " +
                          $"{lines.Count(l => l.Action == CleanupAction.Skip)} families skipped.";
            view.Refresh();
        }

        void ExportPlan()
        {
            var d = new Microsoft.Win32.SaveFileDialog { Filter = "Cleanup plan (*.csv)|*.csv", FileName = "OpenBEP-family-cleanup-plan.csv" };
            if (d.ShowDialog() != true) return;
            File.WriteAllText(d.FileName, CleanupRules.WritePlanText(rows.Select(r => r.Line)), new UTF8Encoding(true));
            status.Text = "Plan written: " + d.FileName;
        }

        /// <summary>A plan written by an AI or edited in a spreadsheet: its lines replace the ticks of the lines they name; new lines are added.</summary>
        void ImportPlan()
        {
            var d = new Microsoft.Win32.OpenFileDialog { Filter = "Cleanup plan (*.csv)|*.csv" };
            if (d.ShowDialog() != true) return;
            var lines = CleanupRules.ReadPlanText(File.ReadAllText(d.FileName, Encoding.UTF8), out var warnings);
            int matched = 0, added = 0;
            foreach (var l in lines)
            {
                var r = rows.FirstOrDefault(x => x.Line.Family == l.Family && x.Line.Current == l.Current && x.Line.Kind == l.Kind);
                if (r != null) { r.Line.Action = l.Action; r.Line.New = l.New; r.Apply = l.Apply; matched++; }
                else { rows.Add(new CleanupRow { Line = l }); added++; }
            }
            Refresh();
            status.Text = $"Plan read: {matched} lines matched, {added} added." + (warnings.Count > 0 ? " " + string.Join(" ", warnings.Take(3)) : "");
        }

        void Run()
        {
            var ticked = rows.Select(r => r.Line).Where(l => l.Apply && CleanupAction.Changes(l.Action)).ToList();
            if (ticked.Count == 0) { status.Text = "Nothing is ticked."; return; }
            var model = SnapshotWriter.ModelPath(doc);
            var dir = string.IsNullOrEmpty(model) ? Path.Combine(Path.GetTempPath(), "OpenBEP-originals") : Path.Combine(Path.GetDirectoryName(model) ?? "", "_OpenBEP-originals", DateTime.Now.ToString("yyyy-MM-dd_HHmm"));
            var families = ticked.Select(l => l.Family).Distinct().Count();
            var td = new TaskDialog("OpenBEP")
            {
                MainInstruction = $"Change {families} families ({ticked.Count} changes)?",
                MainContent = "Each family is opened, cleaned and loaded back. A copy of each original .rfa is saved first in:\n" + dir +
                              "\n\nUndo works per family until the project is saved; after that, load the originals back from that folder.",
                CommonButtons = TaskDialogCommonButtons.Yes | TaskDialogCommonButtons.No
            };
            if (td.Show() != TaskDialogResult.Yes) return;
            try
            {
                Cursor = System.Windows.Input.Cursors.Wait;
                var report = FamilyCleanup.Apply(doc, ticked, dir);
                var csv = Path.Combine(dir, "OpenBEP-family-cleanup-report.csv");
                File.WriteAllText(csv, "Result\n" + string.Join("\n", report.Select(r => "\"" + r.Replace("\"", "\"\"") + "\"")) + "\n", new UTF8Encoding(true));
                File.WriteAllText(Path.Combine(dir, "OpenBEP-family-cleanup-plan.csv"), CleanupRules.WritePlanText(ticked), new UTF8Encoding(true));
                int failed = report.Count(r => r.Contains("FAILED"));
                status.Text = $"Done: {report.Count - failed} changes, {failed} families failed and were left as they were. Report and originals: {dir}";
                foreach (var r in rows.Where(x => x.Apply)) r.Apply = false;
                view.Refresh();
            }
            catch (Exception ex) { status.Text = "Run failed: " + ex.Message; }
            finally { Cursor = null; }
        }
    }
}
