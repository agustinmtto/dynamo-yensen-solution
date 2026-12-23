import { test } from "node:test";
import assert from "node:assert/strict";
import { unitData, agreementData } from "../app/api/panel/inventory";
test("Inventario · omisión, borrado y valores independientes de la revisión", () => {
  const payload = JSON.parse(
    JSON.stringify(
      unitData(
        {
          id: "u",
          rev: 2,
          v: {
            km: 0,
            color: "",
            modelVersion: "LX",
            opening: 0,
            adRev: 3,
            adId: "a",
            note: "Descripción",
            price: "",
          },
        },
        {},
      ),
    ),
  );
  assert.deepEqual(payload, {
    id: "u",
    version: 2,
    km: "0",
    color: null,
    version_modelo: "LX",
    costo_ingreso: "0",
    version_publicacion: 3,
    publicacion_id: "a",
    descripcion: "Descripción",
    precio: null,
    tipo_comision: "fija",
  });
  const mandate = {
    date: "2025-01-01",
    due: "2025-12-31",
    commissionType: "Porcentaje",
    commission: "12.00",
    agreedPrice: "12000.01",
    name: "Titular",
    tax: "20123456789",
    agreement: "Referencia",
    phone: "111",
  };
  const alta = unitData(
    {
      mandate,
      v: {
        entryType: "Mandato de venta",
        brand: "Ford",
        model: "Ka",
        chassis: "ABC",
        plate: "ABC123",
        body: "Auto",
        gear: "Manual",
        fuel: "Nafta",
        year: 2020,
        internal: "Nota",
        state: "Disponible",
      },
    },
    { foto_id: "foto" },
  );
  assert.deepEqual(JSON.parse(JSON.stringify(alta)), {
    tipo: "mandato",
    marca: "Ford",
    modelo: "Ka",
    chasis: "ABC",
    patente: "ABC123",
    carroceria: "Auto",
    caja: "Manual",
    combustible: "Nafta",
    anio: "2020",
    nota_interna: "Nota",
    estado_panel: "Disponible",
    mandato: mandate,
    desde: mandate.date,
    hasta: mandate.due,
    tipo_comision: "porcentual",
    valor_comision: "12.00",
    precio_acordado: "12000.01",
    foto_id: "foto",
  });
  assert.deepEqual(
    agreementData(
      { id: "m", rev: 3, v: { holderRev: 5, phone: "222", agreement: "" } },
      { pdf_id: "pdf", tamano_pdf: 40 },
    ),
    {
      mandato_id: "m",
      version: 3,
      version_titular: 5,
      telefono: "222",
      referencia: "",
      pdf_id: "pdf",
      tamano_pdf: 40,
    },
  );
});
