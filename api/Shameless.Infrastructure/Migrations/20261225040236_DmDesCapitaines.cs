using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shameless.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class DmDesCapitaines : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "dm_envoye_le",
                table: "liens_acces",
                type: "timestamp without time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "dm_player_id",
                table: "liens_acces",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "dm_secret",
                table: "liens_acces",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "dm_envoye_le",
                table: "liens_acces");

            migrationBuilder.DropColumn(
                name: "dm_player_id",
                table: "liens_acces");

            migrationBuilder.DropColumn(
                name: "dm_secret",
                table: "liens_acces");
        }
    }
}
