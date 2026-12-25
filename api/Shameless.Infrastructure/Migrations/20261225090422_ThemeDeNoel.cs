using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shameless.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ThemeDeNoel : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "theme_noel",
                table: "reglages_instance",
                type: "boolean",
                nullable: true);

            migrationBuilder.UpdateData(
                table: "reglages_instance",
                keyColumn: "id",
                keyValue: 1,
                column: "theme_noel",
                value: null);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "theme_noel",
                table: "reglages_instance");
        }
    }
}
