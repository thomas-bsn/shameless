using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Shameless.Application.Entities;

namespace Shameless.Infrastructure.Data.Configurations;

/// <summary>La liaison avec Uchuu (ADR 0024) : une seule ligne, toujours présente.</summary>
public sealed class LiaisonBotConfiguration : IEntityTypeConfiguration<LiaisonBot>
{
    public void Configure(EntityTypeBuilder<LiaisonBot> entity)
    {
        entity.ToTable("liaison_bot", t => t.HasCheckConstraint("ck_liaison_bot_ligne_unique", "id = 1"));
        entity.Property(l => l.Id).ValueGeneratedNever();
        entity.Property(l => l.CodeEmpreinte).HasMaxLength(64);
        entity.Property(l => l.CodeExpireLe).HasColumnType("timestamp without time zone");
        entity.Property(l => l.LieeLe).HasColumnType("timestamp without time zone");
        entity.HasData(new LiaisonBot());
    }
}
