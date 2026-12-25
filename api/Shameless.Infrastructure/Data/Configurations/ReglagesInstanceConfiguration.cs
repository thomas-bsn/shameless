using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Shameless.Application.Entities;

namespace Shameless.Infrastructure.Data.Configurations;

/// <summary>Les réglages de l'Instance (ADR 0025) : une seule ligne, toujours présente.</summary>
public sealed class ReglagesInstanceConfiguration : IEntityTypeConfiguration<ReglagesInstance>
{
    public void Configure(EntityTypeBuilder<ReglagesInstance> entity)
    {
        entity.ToTable("reglages_instance", t => t.HasCheckConstraint("ck_reglages_instance_ligne_unique", "id = 1"));
        entity.Property(r => r.Id).ValueGeneratedNever();
        entity.Property(r => r.Theme).HasConversion<string>().HasMaxLength(20);
        entity.HasData(new ReglagesInstance());
    }
}
