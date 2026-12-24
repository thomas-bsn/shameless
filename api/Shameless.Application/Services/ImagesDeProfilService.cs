using Shameless.Application.Entities;
using Shameless.Application.Interfaces;

namespace Shameless.Application.Services;

public enum SourceDImage { Discord, Champion, Image }

/// <summary>La photo et la bannière qu'un Utilisateur choisit : celles de Discord, un champion (et son skin), ou son image.</summary>
public sealed class ImagesDeProfilService(IUserRepository users, IChampionCatalog champions)
{
    public const int TailleMax = 2 * 1024 * 1024;
    private const int SkinMax = 999;

    public async Task<CommandResult<bool>> ChoisirAsync(
        long discordId, PartieDuProfil partie, SourceDImage source, string? championId, int skin, byte[]? image, CancellationToken ct)
    {
        string? choix = null;
        byte[]? contenu = null;
        switch (source)
        {
            case SourceDImage.Discord:
                // Sans choix, la bannière est le champion le plus joué : préférer celle de Discord se dit.
                if (partie == PartieDuProfil.Banniere) choix = User.BanniereDeDiscord;
                break;
            case SourceDImage.Champion:
                if (skin is < 0 or > SkinMax || (await champions.GetAllAsync(ct)).All(c => c.Id != championId))
                    return CommandResult<bool>.Invalid("Ce champion ou ce skin n'existe pas.");
                choix = $"https://ddragon.leagueoflegends.com/cdn/img/champion/{(partie == PartieDuProfil.Photo ? "tiles" : "centered")}/{championId}_{skin}.jpg";
                break;
            case SourceDImage.Image:
                if (image is not [0xFF, 0xD8, 0xFF, ..])
                    return CommandResult<bool>.Invalid("L'image doit être un JPEG.");
                if (image.Length > TailleMax)
                    return CommandResult<bool>.Invalid("L'image est trop lourde : 2 Mo au maximum.");
                contenu = image;
                break;
            default:
                return CommandResult<bool>.Invalid("Cette source d'image n'existe pas.");
        }
        return await users.ChoisirImageAsync(discordId, partie, choix, contenu)
            ? CommandResult<bool>.Ok(true)
            : CommandResult<bool>.NotFound("Cet utilisateur ne s'est jamais connecté à Shameless.");
    }

    public Task<byte[]?> LireAsync(Guid id) => users.LireImageAsync(id);

    /// <summary>Le retrait par un Administrateur : photo et bannière reviennent à leur réglage de départ.</summary>
    public async Task<bool> RetirerAsync(long discordId) =>
        await users.ChoisirImageAsync(discordId, PartieDuProfil.Photo, null, null)
        && await users.ChoisirImageAsync(discordId, PartieDuProfil.Banniere, null, null);
}
