using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

namespace OpenBepSync
{
    /// <summary>
    /// A small JSON reader and writer with no dependency, so the add-in builds the same for Revit 2022 (.NET Framework 4.8,
    /// no System.Text.Json) and Revit 2025 (.NET 8). Objects read as Dictionary&lt;string, object&gt; (keys in file order),
    /// arrays as List&lt;object&gt;, numbers as double, plus string, bool and null.
    /// </summary>
    public static class Json
    {
        public static object Parse(string text)
        {
            int i = 0;
            text = text.TrimStart('\uFEFF');
            var v = Value(text, ref i);
            Skip(text, ref i);
            if (i < text.Length) throw new FormatException($"JSON: unexpected text at {i}");
            return v;
        }

        static void Skip(string s, ref int i) { while (i < s.Length && char.IsWhiteSpace(s[i])) i++; }

        static object Value(string s, ref int i)
        {
            Skip(s, ref i);
            if (i >= s.Length) throw new FormatException("JSON: unexpected end");
            char c = s[i];
            if (c == '{')
            {
                var o = new OrderedObject(); i++;
                Skip(s, ref i);
                if (s[i] == '}') { i++; return o; }
                while (true)
                {
                    Skip(s, ref i);
                    var k = Str(s, ref i);
                    Skip(s, ref i);
                    if (s[i] != ':') throw new FormatException($"JSON: ':' expected at {i}");
                    i++;
                    o[k] = Value(s, ref i);
                    Skip(s, ref i);
                    if (s[i] == ',') { i++; continue; }
                    if (s[i] == '}') { i++; return o; }
                    throw new FormatException($"JSON: ',' or '}}' expected at {i}");
                }
            }
            if (c == '[')
            {
                var a = new List<object>(); i++;
                Skip(s, ref i);
                if (s[i] == ']') { i++; return a; }
                while (true)
                {
                    a.Add(Value(s, ref i));
                    Skip(s, ref i);
                    if (s[i] == ',') { i++; continue; }
                    if (s[i] == ']') { i++; return a; }
                    throw new FormatException($"JSON: ',' or ']' expected at {i}");
                }
            }
            if (c == '"') return Str(s, ref i);
            if (string.CompareOrdinal(s, i, "true", 0, 4) == 0) { i += 4; return true; }
            if (string.CompareOrdinal(s, i, "false", 0, 5) == 0) { i += 5; return false; }
            if (string.CompareOrdinal(s, i, "null", 0, 4) == 0) { i += 4; return null; }
            int st = i;
            while (i < s.Length && "+-0123456789.eE".IndexOf(s[i]) >= 0) i++;
            if (st == i) throw new FormatException($"JSON: unexpected '{c}' at {i}");
            return double.Parse(s.Substring(st, i - st), NumberStyles.Float, CultureInfo.InvariantCulture);
        }

        static string Str(string s, ref int i)
        {
            if (s[i] != '"') throw new FormatException($"JSON: string expected at {i}");
            i++;
            var b = new StringBuilder();
            while (true)
            {
                char c = s[i++];
                if (c == '"') return b.ToString();
                if (c != '\\') { b.Append(c); continue; }
                char e = s[i++];
                switch (e)
                {
                    case 'n': b.Append('\n'); break;
                    case 't': b.Append('\t'); break;
                    case 'r': b.Append('\r'); break;
                    case 'b': b.Append('\b'); break;
                    case 'f': b.Append('\f'); break;
                    case 'u': b.Append((char)Convert.ToInt32(s.Substring(i, 4), 16)); i += 4; break;
                    default: b.Append(e); break;
                }
            }
        }

        // ---- helpers to read the tree ----
        public static IDictionary<string, object> Obj(object o, string key) => (o as IDictionary<string, object>) != null && ((IDictionary<string, object>)o).TryGetValue(key, out var v) ? v as IDictionary<string, object> : null;
        public static List<object> Arr(object o, string key) => (o as IDictionary<string, object>) != null && ((IDictionary<string, object>)o).TryGetValue(key, out var v) ? v as List<object> : null;
        public static string Str(object o, string key) => (o as IDictionary<string, object>) != null && ((IDictionary<string, object>)o).TryGetValue(key, out var v) ? v as string : null;
        public static bool Has(object o, string key) => o is IDictionary<string, object> d && d.ContainsKey(key) && d[key] != null;
        public static List<string> Strings(object o, string key) => Arr(o, key)?.OfType<string>().ToList() ?? new List<string>();

        // ---- writer: indent = 1 space per level, like JSON.stringify(x, null, 1) ----
        public static string Write(object v, int indent = 1)
        {
            var b = new StringBuilder();
            W(b, v, indent, 0);
            return b.ToString();
        }

        static void W(StringBuilder b, object v, int ind, int depth)
        {
            switch (v)
            {
                case null: b.Append("null"); return;
                case string s: Quote(b, s); return;
                case bool t: b.Append(t ? "true" : "false"); return;
                case int n: b.Append(n.ToString(CultureInfo.InvariantCulture)); return;
                case long n: b.Append(n.ToString(CultureInfo.InvariantCulture)); return;
                case double d: b.Append(d == Math.Floor(d) && Math.Abs(d) < 1e15 ? ((long)d).ToString(CultureInfo.InvariantCulture) : d.ToString("R", CultureInfo.InvariantCulture)); return;
                case IDictionary<string, object> o:
                    if (o.Count == 0) { b.Append("{}"); return; }
                    b.Append('{');
                    bool first = true;
                    foreach (var kv in o)
                    {
                        if (!first) b.Append(',');
                        first = false;
                        NL(b, ind, depth + 1); Quote(b, kv.Key); b.Append(ind > 0 ? ": " : ":"); W(b, kv.Value, ind, depth + 1);
                    }
                    NL(b, ind, depth); b.Append('}');
                    return;
                case System.Collections.IEnumerable a:
                    var items = a.Cast<object>().ToList();
                    if (items.Count == 0) { b.Append("[]"); return; }
                    b.Append('[');
                    for (int k = 0; k < items.Count; k++)
                    {
                        if (k > 0) b.Append(',');
                        NL(b, ind, depth + 1); W(b, items[k], ind, depth + 1);
                    }
                    NL(b, ind, depth); b.Append(']');
                    return;
                default: Quote(b, Convert.ToString(v, CultureInfo.InvariantCulture)); return;
            }
        }

        static void NL(StringBuilder b, int ind, int depth) { if (ind <= 0) return; b.Append('\n'); b.Append(' ', ind * depth); }

        static void Quote(StringBuilder b, string s)
        {
            b.Append('"');
            foreach (char c in s)
            {
                switch (c)
                {
                    case '"': b.Append("\\\""); break;
                    case '\\': b.Append("\\\\"); break;
                    case '\n': b.Append("\\n"); break;
                    case '\r': b.Append("\\r"); break;
                    case '\t': b.Append("\\t"); break;
                    case '\b': b.Append("\\b"); break;
                    case '\f': b.Append("\\f"); break;
                    default:
                        if (c < 0x20) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c);
                        break;
                }
            }
            b.Append('"');
        }
    }

    /// <summary>A dictionary that keeps keys in insertion order, so a written file reads in the order it was built.</summary>
    public class OrderedObject : IDictionary<string, object>
    {
        readonly List<string> keys = new List<string>();
        readonly Dictionary<string, object> map = new Dictionary<string, object>();
        public object this[string key]
        {
            get => map[key];
            set { if (!map.ContainsKey(key)) keys.Add(key); map[key] = value; }
        }
        public ICollection<string> Keys => keys.ToList();
        public ICollection<object> Values => keys.Select(k => map[k]).ToList();
        public int Count => keys.Count;
        public bool IsReadOnly => false;
        public void Add(string key, object value) { if (map.ContainsKey(key)) throw new ArgumentException("duplicate key " + key); this[key] = value; }
        public void Add(KeyValuePair<string, object> item) => Add(item.Key, item.Value);
        public void Clear() { keys.Clear(); map.Clear(); }
        public bool Contains(KeyValuePair<string, object> item) => map.ContainsKey(item.Key) && Equals(map[item.Key], item.Value);
        public bool ContainsKey(string key) => map.ContainsKey(key);
        public void CopyTo(KeyValuePair<string, object>[] array, int arrayIndex) { foreach (var kv in this) array[arrayIndex++] = kv; }
        public IEnumerator<KeyValuePair<string, object>> GetEnumerator() { foreach (var k in keys) yield return new KeyValuePair<string, object>(k, map[k]); }
        System.Collections.IEnumerator System.Collections.IEnumerable.GetEnumerator() => GetEnumerator();
        public bool Remove(string key) { if (!map.Remove(key)) return false; keys.Remove(key); return true; }
        public bool Remove(KeyValuePair<string, object> item) => Contains(item) && Remove(item.Key);
        public bool TryGetValue(string key, out object value) => map.TryGetValue(key, out value);
    }
}
