using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Shameless.Application.Companion;
using Shameless.Application.Entities;

namespace Shameless.Infrastructure.Data.Configurations;

/// <summary>Les replays envoyés par le Companion (ADR 0026).</summary>
public sealed class ReplayDeGameConfiguration : IEntityTypeConfiguration<ReplayDeGame>
{
    public void Configure(EntityTypeBuilder<ReplayDeGame> entity)
    {
        entity.ToTable("replays");
        entity.HasKey(e => e.Id);
        entity.Property(e => e.Id).UseIdentityByDefaultColumn();
        entity.Property(e => e.RiotMatchId).HasMaxLength(RapportDeGame.LongueurMaxRiotMatchId).IsRequired();
        // json et non jsonb : le brut reste tel que reçu, et n'est jamais interrogé en SQL.
        entity.Property(e => e.Contenu).HasColumnType("json").IsRequired();
        entity.Property(e => e.RecuLe).HasColumnType("timestamp without time zone");

        entity.HasOne<CustomGame>().WithMany().HasForeignKey(e => e.GameId).OnDelete(DeleteBehavior.Cascade);

        // Plusieurs Companions peuvent envoyer la même partie : un seul replay est gardé.
        entity.HasIndex(e => e.RiotMatchId).IsUnique();
    }
}
