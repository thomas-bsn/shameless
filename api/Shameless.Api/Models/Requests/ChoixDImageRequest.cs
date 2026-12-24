using Shameless.Application.Services;

namespace Shameless.Api.Models.Requests;

/// <param name="ChampionId">Pour un champion : son id Data Dragon.</param>
/// <param name="Skin">Pour un champion : le numéro du skin, 0 pour le classique.</param>
/// <param name="Image">Pour une image envoyée : un JPEG en base64, 2 Mo au maximum.</param>
public sealed record ChoixDImageRequest(SourceDImage Source, string? ChampionId = null, int Skin = 0, byte[]? Image = null);
