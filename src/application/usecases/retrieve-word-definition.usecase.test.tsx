import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import { retrieveWordDefinitionUsecase } from "./retrieve-word-definition.usecase.tsx";

function buildWordLink(word: string) {
  return `https://t.me/test_bot?text=${encodeURIComponent(`/rae ${word}`)}`;
}

describe("retrieveWordDefinitionUsecase", () => {
  it("renders definitions, synonyms and links from an RAE fixture", async () => {
    const { db, storage } = createTestDatabase();

    try {
      const result = await retrieveWordDefinitionUsecase({
        rae: db.rae,
        palabra: "hola",
        buildWordLink,
        acepcionIndex: 0,
      });

      if (!result || "sugerencias" in result) {
        throw new Error("expected a definition result");
      }
      expect(result).toMatchObject({
        url: "https://dle.rae.es/hola",
        word: "hola",
        acepciones: ["hola"],
        more: [],
        etimologia: null,
      });
      expect(result.definiciones).toHaveLength(3);

      const definitions = result.definiciones.map((node) => renderToStaticMarkup(<>{node}</>));
      expect(definitions[0]).toContain("<b>1.</b>  interj.  Usado como salutación familiar.");
      expect(definitions[0]).toContain("Sinónimos y afines");
      expect(definitions[0]).toContain('href="https://t.me/test_bot?text=%2Frae%20ambolo"');
      expect(definitions[1]).toContain("<b>2.</b>  interj. poco usado");
      expect(definitions[2]).toContain("<b>3.</b>  interj. desusado");
    } finally {
      await storage.dispose();
    }
  });

  it("selects one of several acepciones and builds the 'more' list", async () => {
    const { db, storage } = createTestDatabase();

    try {
      const first = await retrieveWordDefinitionUsecase({
        rae: db.rae,
        palabra: "gato",
        buildWordLink,
        acepcionIndex: 0,
      });

      if (!first || "sugerencias" in first) {
        throw new Error("expected a definition result");
      }
      expect(first.word).toBe("gato1, gata");
      expect(first.acepciones).toEqual(["gato1, gata", "gato2", "gato3"]);
      expect(first.more.length).toBeGreaterThan(0);
      expect(renderToStaticMarkup(<>{first.more[0]?.title}</>)).toContain("ata el gato");
      expect(renderToStaticMarkup(<>{first.more[1]?.title}</>)).toContain(
        "buscar el gato en el garbanzal",
      );

      const firstDefinition = renderToStaticMarkup(<>{first.definiciones[0]}</>);
      expect(firstDefinition).toContain("<b>1.a.</b>");
      expect(firstDefinition).toContain("Mamífero de la familia de los félidos");
      expect(firstDefinition).toContain('href="https://t.me/test_bot?text=%2Frae%20cucho"');

      const second = await retrieveWordDefinitionUsecase({
        rae: db.rae,
        palabra: "gato",
        buildWordLink,
        acepcionIndex: 1,
      });
      if (!second || "sugerencias" in second) {
        throw new Error("expected a definition result");
      }
      expect(second.word).toBe("gato2");
      expect(second.definiciones.length).toBeGreaterThan(0);
    } finally {
      await storage.dispose();
    }
  });

  it("returns null when RAE has no entry", async () => {
    const { db, storage } = createTestDatabase();

    try {
      const result = await retrieveWordDefinitionUsecase({
        rae: db.rae,
        palabra: "asdfgh",
        buildWordLink,
        acepcionIndex: 0,
      });
      expect(result).toBeNull();
    } finally {
      await storage.dispose();
    }
  });

  it("returns suggestions from the item-list markup", async () => {
    const { db, storage } = createTestDatabase();

    try {
      const result = await retrieveWordDefinitionUsecase({
        rae: db.rae,
        palabra: "casaa",
        buildWordLink,
        acepcionIndex: 0,
      });

      expect(result).toEqual({
        sugerencias: [
          { word: "casa", label: "casa" },
          { word: "casal", label: "casal" },
        ],
      });
    } finally {
      await storage.dispose();
    }
  });
});
