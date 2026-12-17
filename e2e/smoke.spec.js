import { test, expect } from '@playwright/test';

// Pruebas de humo: el juego arranca, dibuja, se puede jugar y no ensucia la consola.
// En CI no hay GPU y WebGL va por software (unos 5 FPS): por eso las esperas son largas.

/** Avisos del driver de WebGL por software: no son del juego. */
const IGNORED = [/GL Driver Message/, /GPU stall due to ReadPixels/];

/** Recoge errores y avisos de la consola; al final del test no debe quedar ninguno. */
function watchConsole(page) {
  const problems = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error' && msg.type() !== 'warning') return;
    if (IGNORED.some((re) => re.test(msg.text()))) return;
    problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`excepción: ${err.message}`));
  return problems;
}

/** Lee del contador de depuración (?debug) el número que precede a `label`. */
async function debugStat(page, label) {
  const text = (await page.locator('#fps').textContent()) ?? '';
  const match = text.match(new RegExp(`(\\d+) ${label}`));
  return match ? Number(match[1]) : NaN;
}

test.describe('SoS', () => {
  let problems;

  test.beforeEach(async ({ page }) => {
    problems = watchConsole(page);
  });

  test.afterEach(() => {
    expect(problems, 'errores o avisos en la consola').toEqual([]);
  });

  test('arranca en la pantalla de título y dibuja la escena', async ({ page }) => {
    await page.goto('/?debug');
    await expect(page.locator('.game-title')).toHaveText('SoS');
    await expect(page.locator('#btn-play')).toHaveText('Jugar');
    await expect(page.locator('#overlay-info')).toContainText('Dificultad: Medio');
    await expect(page.locator('#hud')).toBeHidden();

    // El contador de depuración aparece cuando ya se ha dibujado algún frame.
    await expect.poll(() => debugStat(page, 'draw calls'), { timeout: 20_000 }).toBeGreaterThan(50);
  });

  test('las opciones se aplican y se guardan', async ({ page }) => {
    await page.goto('/');

    // Pestañas.
    await page.getByRole('tab', { name: 'Controles' }).click();
    await expect(page.locator('#tab-controls')).toBeVisible();
    await expect(page.locator('#tab-options')).toBeHidden();
    await page.getByRole('tab', { name: 'Opciones' }).click();
    await expect(page.locator('#tab-options')).toBeVisible();

    // Selectores y deslizador.
    await page.locator('#set-shadows [data-value="off"]').click();
    await page.locator('#set-difficulty [data-value="high"]').click();
    await page.locator('#set-fov').fill('90');
    await expect(page.locator('#set-fov-val')).toHaveText('90°');
    await expect(page.locator('#overlay-info')).toContainText('Dificultad: Alto');

    // Tras recargar siguen igual; y se pueden volver a activar las sombras.
    await page.reload();
    await expect(page.locator('#set-shadows [data-value="off"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#set-difficulty [data-value="high"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#set-fov')).toHaveValue('90');
    await page.locator('#set-shadows [data-value="low"]').click();
    await page.locator('#set-shadows [data-value="high"]').click();
    await expect(page.locator('#set-shadows [data-value="high"]')).toHaveAttribute('aria-checked', 'true');
  });

  test('se juega una oleada: aparecen monstruos, se dispara, se pausa y se sale al menú', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/?debug');
    await page.locator('#btn-play').click();
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#hud')).toBeVisible();

    // Primera oleada: los monstruos aparecen y buscan ruta hacia el jugador.
    await expect(page.locator('#hud-wave')).toHaveText('1', { timeout: 60_000 });
    await expect.poll(() => debugStat(page, 'monstruos'), { timeout: 60_000 }).toBeGreaterThan(0);

    // Disparar gasta munición.
    await page.mouse.move(640, 360);
    await page.mouse.down();
    await expect.poll(async () => Number(await page.locator('#hud-ammo').textContent()), { timeout: 20_000 })
      .toBeLessThan(30);
    await page.mouse.up();

    // Cambiar de arma.
    await page.keyboard.press('Digit2');
    await expect(page.locator('#hud-weapon-name')).toHaveText('Escopeta', { timeout: 20_000 });

    // Pausa (soltar el ratón) y salir al menú.
    await page.evaluate(() => document.exitPointerLock());
    await expect(page.locator('#overlay-title')).toHaveText('Pausa');
    await expect(page.locator('#set-difficulty [data-value="medium"]')).toBeDisabled();
    await page.locator('#btn-menu').click();
    await expect(page.locator('#title-block')).toBeVisible();
    await expect(page.locator('#btn-play')).toHaveText('Jugar');
    await expect(page.locator('#hud')).toBeHidden();
  });
});
