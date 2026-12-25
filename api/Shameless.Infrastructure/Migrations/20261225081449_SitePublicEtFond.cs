using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shameless.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class SitePublicEtFond : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "fond_en_clips",
                table: "reglages_instance",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "site_public",
                table: "reglages_instance",
                type: "boolean",
                nullable: true);

            migrationBuilder.UpdateData(
                table: "reglages_instance",
                keyColumn: "id",
                keyValue: 1,
                columns: new[] { "fond_en_clips", "site_public" },
                values: new object[] { null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "fond_en_clips",
                table: "reglages_instance");

            migrationBuilder.DropColumn(
                name: "site_public",
                table: "reglages_instance");
        }
    }
}
