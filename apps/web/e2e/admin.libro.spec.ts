import { test, expect } from "@playwright/test";
import {
  activarPersona,
  borrarPersona,
  crearPersona,
  crearRecuerdo,
  loginAdmin,
} from "./helpers";

test("Libro: genera capítulos, muestra el texto narrado y exporta HTML y PDF", async ({
  page,
}) => {
  const token = await loginAdmin(page);
  const nombre = `Prueba Libro ${Date.now()}`;
  const personaId = await crearPersona(page, token, nombre);
  await crearRecuerdo(page, token, personaId, {
    titulo: "El patio de la abuela",
    descripcion:
      "En el patio había un limonero y una parra. Mi madre tendía la ropa los lunes.",
    etapa: "infancia",
  });
  await crearRecuerdo(page, token, personaId, {
    titulo: "El primer trabajo",
    descripcion:
      "Entré a trabajar en la fábrica a los dieciséis, con delantal blanco.",
    etapa: "juventud",
  });
  await activarPersona(page, personaId);

  try {
    await page.goto("/admin/libro");
    await expect(
      page.getByRole("heading", { name: "Libro de recuerdos" }),
    ).toBeVisible();
    await expect(page.getByText("Aún no hay libro")).toBeVisible();

    await page.getByRole("button", { name: "Generar libro" }).click();
    await expect(
      page.getByText("Libro generado. Ya puedes exportarlo."),
    ).toBeVisible({
      timeout: 30000,
    });

    // Dos capítulos: infancia y juventud.
    await expect(page.getByText("Infancia", { exact: true })).toBeVisible();
    await expect(page.getByText("Juventud", { exact: true })).toBeVisible();

    // El capítulo se abre y muestra el texto narrado (plantilla en modo demo).
    await page.getByText("Infancia", { exact: true }).click();
    await expect(
      page.getByText(/Este capítulo recoge un recuerdo de la infancia/),
    ).toBeVisible();
    await expect(page.getByText(/limonero y una parra/)).toBeVisible();

    // Exportación HTML y PDF.
    for (const [boton, extension] of [
      ["Exportar HTML", /\.html$/],
      ["Exportar PDF", /\.pdf$/],
    ] as const) {
      const descarga = page.waitForEvent("download");
      await page.getByRole("button", { name: boton }).click();
      const archivo = await descarga;
      expect(archivo.suggestedFilename()).toMatch(extension);
    }
  } finally {
    await borrarPersona(page, token, personaId, nombre);
  }
});

test("Libro: sin recuerdos el libro no inventa capítulos", async ({ page }) => {
  const token = await loginAdmin(page);
  const nombre = `Prueba Libro Vacío ${Date.now()}`;
  const personaId = await crearPersona(page, token, nombre);
  await activarPersona(page, personaId);

  try {
    await page.goto("/admin/libro");
    await page.getByRole("button", { name: "Generar libro" }).click();
    await expect(
      page.getByText("Libro generado. Ya puedes exportarlo."),
    ).toBeVisible({
      timeout: 30000,
    });
    await expect(
      page.getByText("No hay capítulos todavía. Añade y valida recuerdos."),
    ).toBeVisible();
  } finally {
    await borrarPersona(page, token, personaId, nombre);
  }
});
