using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shameless.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class LiaisonBot : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "liaison_bot",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    code_empreinte = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    code_expire_le = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    bot_url = table.Column<string>(type: "text", nullable: true),
                    secrets = table.Column<string>(type: "text", nullable: true),
                    liee_le = table.Column<DateTime>(type: "timestamp without time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_liaison_bot", x => x.id);
                    table.CheckConstraint("ck_liaison_bot_ligne_unique", "id = 1");
                });

            migrationBuilder.InsertData(
                table: "liaison_bot",
                columns: new[] { "id", "bot_url", "code_empreinte", "code_expire_le", "liee_le", "secrets" },
                values: new object[] { 1, null, null, null, null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "liaison_bot");
        }
    }
}
