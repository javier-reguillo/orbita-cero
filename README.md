# Órbita Cero

## Desarrollo local

```sh
npm ci
npm run dev
```

Vite muestra la dirección local en la consola. Usa las flechas para moverte, Espacio para disparar y Esc para pausar.

## Pruebas

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

`npm test` comprueba las reglas del juego y del top 10 con Node. Playwright levanta su propio servidor local y prueba el menú, el teclado, la pausa, el guardado de marcas y los avisos de la nodriza.

Si ya tienes Chrome instalado en Windows, puedes usarlo para las pruebas de navegador desde PowerShell.

```powershell
$env:ORBITA_BROWSER_CHANNEL = 'chrome'
npm.cmd run test:e2e
```

`npm run build` genera `dist/` para publicar la web.
