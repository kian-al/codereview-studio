namespace ReviewStudio.Application;

public static class GitRef
{
    public static bool Valid(string name) =>
        name.Length is > 0 and <= 255 && name != "HEAD" && !name.StartsWith('-') &&
        !name.Contains("..") && name.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-' or '/') &&
        name.Split('/').All(part => part.Length > 0 && !part.StartsWith('.') && !part.EndsWith('.') &&
            !part.EndsWith(".lock", StringComparison.OrdinalIgnoreCase)) && SourceScreen.Allows(name);
}
