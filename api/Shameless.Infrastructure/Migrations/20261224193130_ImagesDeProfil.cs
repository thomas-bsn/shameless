using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shameless.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ImagesDeProfil : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "banniere_choisie",
                table: "users",
                type: "character varying",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "photo_choisie",
                table: "users",
                type: "character varying",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "images_de_profil",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<int>(type: "integer", nullable: false),
                    partie = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    contenu = table.Column<byte[]>(type: "bytea", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("images_de_profil_pk", x => x.id);
                    table.ForeignKey(
                        name: "fk_images_de_profil_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_images_de_profil_user_id_partie",
                table: "images_de_profil",
                columns: new[] { "user_id", "partie" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "images_de_profil");

            migrationBuilder.DropColumn(
                name: "banniere_choisie",
                table: "users");

            migrationBuilder.DropColumn(
                name: "photo_choisie",
                table: "users");
        }
    }
}
