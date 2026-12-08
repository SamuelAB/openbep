using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using Document = Autodesk.Revit.DB.Document;

namespace OpenBepSync
{
    /// <summary>One small window: requirement file, folder, role code, automatic export, and Export now.</summary>
    public class SnapshotWindow : Window
    {
        readonly Document doc;
        readonly string model;
        readonly SnapshotSettings s;
        readonly TextBox req = new TextBox { Margin = new Thickness(0, 0, 6, 0) };
        readonly TextBox folder = new TextBox { Margin = new Thickness(0, 0, 6, 0) };
        readonly ComboBox role = new ComboBox { IsEditable = true, Width = 160, HorizontalAlignment = HorizontalAlignment.Left };
        readonly CheckBox onSync = new CheckBox { Content = "Export after each sync with central", Margin = new Thickness(0, 4, 0, 0) };
        readonly CheckBox onSave = new CheckBox { Content = "Export after each save", Margin = new Thickness(0, 4, 0, 0) };
        readonly TextBox minutes = new TextBox { Width = 50, Margin = new Thickness(6, 0, 6, 0) };
        readonly TextBlock status = new TextBlock { TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 10, 0, 0) };

        public SnapshotWindow(Document doc)
        {
            this.doc = doc;
            model = SnapshotWriter.ModelPath(doc);
            s = SnapshotSettings.Load(model);
            Title = "OpenBEP: export snapshot";
            Width = 760; SizeToContent = SizeToContent.Height; ResizeMode = ResizeMode.CanResizeWithGrip;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            FontSize = 13;

            var p = new StackPanel { Margin = new Thickness(14) };
            p.Children.Add(new TextBlock { TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 0, 0, 10),
                Text = "Writes what this model holds for each value the plan asks (one small JSON file), for the owner's compliance dashboard. " +
                       "Reads the model only; changes nothing. No user names are written." });
            p.Children.Add(Label("Plan's requirement file (BEP Builder, step Element requirements)"));
            p.Children.Add(Row(req, "Browse…", () => { var d = new Microsoft.Win32.OpenFileDialog { Filter = "OpenBEP requirement file (*.json)|*.json" }; if (d.ShowDialog() == true) req.Text = d.FileName; }));
            p.Children.Add(Label("Folder the snapshots go to (the plan names it, usually in the project's CDE)"));
            p.Children.Add(Row(folder, "Browse…", () =>
            {
                var d = new Microsoft.Win32.SaveFileDialog { FileName = "pick this folder", Title = "Open the folder, then Save" };
                if (d.ShowDialog() == true) folder.Text = Path.GetDirectoryName(d.FileName);
            }));
            p.Children.Add(Label("This model's role code in the plan"));
            foreach (var c in new[] { "ARCH", "STRUCT", "MEP", "MECH", "ELECT", "PLUMB", "FIRE", "CIVIL", "LAND", "CON" }) role.Items.Add(c);
            p.Children.Add(role);
            p.Children.Add(Label("Automatic export (saved beside the central model, so the whole team shares it)"));
            p.Children.Add(onSync);
            p.Children.Add(onSave);
            var m = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 6, 0, 0) };
            m.Children.Add(new TextBlock { Text = "At most once every", VerticalAlignment = VerticalAlignment.Center });
            m.Children.Add(minutes);
            m.Children.Add(new TextBlock { Text = "minutes", VerticalAlignment = VerticalAlignment.Center });
            p.Children.Add(m);
            p.Children.Add(status);

            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 14, 0, 0) };
            var save = new Button { Content = "Save settings", Padding = new Thickness(14, 4, 14, 4), Margin = new Thickness(0, 0, 8, 0) };
            var export = new Button { Content = "Export now", Padding = new Thickness(14, 4, 14, 4), Margin = new Thickness(0, 0, 8, 0), IsDefault = true };
            var close = new Button { Content = "Close", Padding = new Thickness(14, 4, 14, 4), IsCancel = true };
            save.Click += (a, b) => { Collect(); var where = s.Save(model); status.Text = where != null ? "Settings saved: " + where : "Could not save the settings."; };
            export.Click += (a, b) => Export();
            buttons.Children.Add(save); buttons.Children.Add(export); buttons.Children.Add(close);
            p.Children.Add(buttons);
            Content = p;

            req.Text = s.RequirementFile; folder.Text = s.Folder; role.Text = s.Role;
            onSync.IsChecked = s.AutoOnSync; onSave.IsChecked = s.AutoOnSave; minutes.Text = s.Minutes.ToString();
            if (string.IsNullOrEmpty(model)) status.Text = "Save the model first: the settings are kept beside it.";
            else if (s.LastExport != null) status.Text = $"Last export: {s.LastExport:yyyy-MM-dd HH:mm}";
        }

        static TextBlock Label(string t) => new TextBlock { Text = t, FontWeight = FontWeights.SemiBold, Margin = new Thickness(0, 10, 0, 3), TextWrapping = TextWrapping.Wrap };

        static Grid Row(TextBox box, string button, Action click)
        {
            var g = new Grid();
            g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            var b = new Button { Content = button, Padding = new Thickness(10, 2, 10, 2) };
            b.Click += (s, e) => click();
            Grid.SetColumn(b, 1);
            g.Children.Add(box); g.Children.Add(b);
            return g;
        }

        void Collect()
        {
            s.RequirementFile = req.Text.Trim(); s.Folder = folder.Text.Trim(); s.Role = role.Text.Trim().ToUpperInvariant();
            s.AutoOnSync = onSync.IsChecked == true; s.AutoOnSave = onSave.IsChecked == true;
            if (int.TryParse(minutes.Text, out var n) && n >= 1) s.Minutes = n;
        }

        void Export()
        {
            Collect();
            var problem = s.Problem();
            if (problem != null) { status.Text = problem; return; }
            try
            {
                Cursor = System.Windows.Input.Cursors.Wait;
                var r = SnapshotWriter.Export(doc, s, "manual");
                s.LastExport = r.Snapshot.Exported;
                s.Save(model);
                var byCat = r.Snapshot.Elements.GroupBy(e => e.Category).OrderByDescending(g => g.Count()).Take(6).Select(g => $"{g.Key} {g.Count()}");
                status.Text = $"Wrote {Path.GetFileName(r.Path)}: {r.Snapshot.Elements.Count} elements ({string.Join(", ", byCat)}), {r.Snapshot.Model.Warnings} warnings, in {r.Took.TotalSeconds:0.0} s." +
                              (r.Notes.Count > 0 ? "\n" + string.Join("\n", r.Notes.Take(5)) : "");
            }
            catch (Exception ex) { status.Text = "Export failed: " + ex.Message; }
            finally { Cursor = null; }
        }
    }
}
