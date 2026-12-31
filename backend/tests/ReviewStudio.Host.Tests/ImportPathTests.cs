using ReviewStudio.Application;
using Xunit;

public sealed class ImportPathTests
{
    [Fact]
    public void UnixDirectoriesAreNotOneEncodedCredential()
    {
        const string path = "/private/var/folders/ab/q1w2e3r4t5y6u7i8o9p0asdfghjk/T/crs-import-4a7z9p2x/Local Project";
        Assert.False(SourceScreen.Allows(path));
        Assert.True(SourceScreen.AllowsLocalPath(path));
    }

    [Theory]
    [InlineData("/home/secret=example/project")]
    [InlineData("/home/ghp_syntheticfixture/project")]
    [InlineData("/home/0123456789abcdefghijklmnopqrstuvwxyz/project")]
    [InlineData("/home/Basic fixture/project")]
    [InlineData("https://fixture@example.invalid/project")]
    public void RetainsCredentialRejection(string path) => Assert.False(SourceScreen.AllowsLocalPath(path));
}
