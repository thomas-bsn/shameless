using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shameless.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ReglagesInstance : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "votes_ferment_le",
                table: "custom_games",
                type: "timestamp without time zone",
                nullable: true);

            // Les games déjà finies gardent la durée de vote qu'elles avaient : 10 minutes.
            migrationBuilder.Sql("UPDATE custom_games SET votes_ferment_le = completed_at + interval '10 minutes' WHERE completed_at IS NOT NULL;");

            migrationBuilder.CreateTable(
                name: "reglages_instance",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    cle_riot = table.Column<string>(type: "text", nullable: true),
                    actualisation_active = table.Column<bool>(type: "boolean", nullable: true),
                    actualisation_heures = table.Column<int>(type: "integer", nullable: true),
                    fermeture_soiree_minutes = table.Column<int>(type: "integer", nullable: true),
                    duree_du_vote_minutes = table.Column<int>(type: "integer", nullable: true),
                    taille_max_clip_mo = table.Column<int>(type: "integer", nullable: true),
                    fuseau_horaire = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_reglages_instance", x => x.id);
                    table.CheckConstraint("ck_reglages_instance_ligne_unique", "id = 1");
                });

            migrationBuilder.InsertData(
                table: "reglages_instance",
                columns: new[] { "id", "actualisation_active", "actualisation_heures", "cle_riot", "duree_du_vote_minutes", "fermeture_soiree_minutes", "fuseau_horaire", "taille_max_clip_mo" },
                values: new object[] { 1, null, null, null, null, null, null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "reglages_instance");

            migrationBuilder.DropColumn(
                name: "votes_ferment_le",
                table: "custom_games");
        }
    }
}
