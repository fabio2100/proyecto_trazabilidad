import { readFile } from 'fs/promises';
import path from 'path';
import {
  PDFOperator,
  PDFOperatorNames,
  PDFPage,
  closePath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setFillingColor,
} from 'pdf-lib';

interface LogoShape {
  color: ReturnType<typeof rgb>;
  subpaths: [number, number][][];
}

export interface SvgLogo {
  width: number;
  height: number;
  shapes: LogoShape[];
}

/**
 * Lee un SVG de /public compuesto solo por poligonos (comandos M y Z absolutos)
 * para poder dibujarlo como vector en el PDF.
 */
export async function loadSvgLogo(fileName: string): Promise<SvgLogo> {
  const svg = await readFile(path.join(process.cwd(), 'public', fileName), 'utf8');

  const viewBox = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  if (!viewBox) throw new Error(`SVG sin viewBox: ${fileName}`);

  const shapes = Array.from(
    svg.matchAll(/<path fill="#([0-9a-f]{6})"[^>]*? d="([^"]+)"/gi),
    ([, hex, d]): LogoShape => ({
      color: rgb(
        parseInt(hex.slice(0, 2), 16) / 255,
        parseInt(hex.slice(2, 4), 16) / 255,
        parseInt(hex.slice(4, 6), 16) / 255,
      ),
      subpaths: d
        .split('Z')
        .map((subpath) =>
          Array.from(subpath.matchAll(/(-?[\d.]+),(-?[\d.]+)/g), (m): [number, number] => [
            Number(m[1]),
            Number(m[2]),
          ]),
        )
        .filter((points) => points.length > 0),
    }),
  );

  return { width: Number(viewBox[1]), height: Number(viewBox[2]), shapes };
}

/** Dibuja el logo con su esquina superior izquierda en (x, top). */
export function drawSvgLogo(page: PDFPage, logo: SvgLogo, x: number, top: number, width: number) {
  const scale = width / logo.width;

  for (const { color, subpaths } of logo.shapes) {
    const operators: PDFOperator[] = [pushGraphicsState(), setFillingColor(color)];

    for (const points of subpaths) {
      points.forEach(([px, py], index) => {
        const op = index === 0 ? moveTo : lineTo;
        operators.push(op(x + px * scale, top - py * scale));
      });
      operators.push(closePath());
    }

    // El SVG usa fill-rule="evenodd" (huecos de las letras).
    operators.push(PDFOperator.of(PDFOperatorNames.FillEvenOdd), popGraphicsState());
    page.pushOperators(...operators);
  }
}
