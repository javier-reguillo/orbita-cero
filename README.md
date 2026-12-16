# Órbita Cero

Órbita Cero es un juego arcade de naves para navegador, inspirado en los clásicos de invasores. Defiende la última órbita en oleadas sin fin, esquiva las habilidades de los enemigos y consigue una marca para el Top 10. Está hecho con JavaScript, Phaser y Vite.

**[Jugar a Órbita Cero](https://preview.d1nbqe1f4gh2gx.amplifyapp.com/)**

## Cómo jugar

| Tecla | Acción |
| --- | --- |
| `←` / `→` | Mover la nave |
| `Espacio` | Disparar. Mantén pulsada la tecla para repetir el disparo |
| `Esc` | Pausar o continuar |

- Empiezas cada oleada con **3 vidas y 40 disparos**. Si agotas la munición, recuperas 10 de munición después de una animcación de autorecarga.
- Algunas naves sueltan cápsulas, la cian da **25 unidades de munición** la dorada da **3 disparos perforantes**.
- Cada cinco oleadas aparece una **nodriza**. Destruye los generadores para exponer el núcleo de la nodriza.
- Al superar una oleada ganas un bonus de puntos por las vidas que conserves. Desde el menú de pausa (Esc) puedes guardar y reanudar más tarde desde el inicio de la oleada pendiente, con los puntos acumulados hasta la última oleada superada.

## Desarrollo local

Usa Node.js 24 y npm. Clona el repositorio e instala las dependencias.

```sh
git clone https://github.com/javier-reguillo/orbita-cero.git
cd orbita-cero
npm ci
npm run dev
```

Abre la dirección que muestra Vite en la consola, normalmente `http://localhost:5173/`. En local, el Top 10 funciona con el almacenamiento del navegador. La configuración de AWS es opcional.

## Estructura del proyecto

| Archivo o carpeta | Contenido |
| --- | --- |
| [`src/main.js`](src/main.js) | Punto de entrada. Arranca Phaser y conecta el teclado, los menús y la partida |
| [`src/arena.js`](src/arena.js) | Simulación del combate, munición, colisiones y puntuación |
| [`src/levels.js`](src/levels.js) | Generación de formaciones y progresión de dificultad |
| [`src/enemy-attacks.js`](src/enemy-attacks.js) y [`src/mothership.js`](src/mothership.js) | Habilidades enemigas y combate contra la nodriza |
| [`src/scene.js`](src/scene.js), [`src/game-view.js`](src/game-view.js) e [`index.html`](index.html) | Escena de Phaser, interfaz y menús |
| [`src/progress.js`](src/progress.js) y [`src/leaderboard.js`](src/leaderboard.js) | Guardado de partidas y clasificación local |
| [`src/leaderboard-api.js`](src/leaderboard-api.js) | Cliente HTTP que consulta el Top 10 online y envía marcas |
| [`backend/`](backend/) | API del ranking, acceso a DynamoDB y plantilla de despliegue de AWS SAM |
| [`test/unit/`](test/unit/) y [`test/browser/`](test/browser/) | Pruebas unitarias con Node y pruebas de navegador con Playwright |

## Pruebas

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

`npm test` comprueba el combate, la generación de oleadas, el guardado y las reglas de puntuación de la API. Playwright arranca el juego en un servidor local y comprueba los controles, la recarga, el guardado de marcas y los avisos de ataque.

En Windows también puedes ejecutar las pruebas con Chrome instalado, desde PowerShell.

```powershell
$env:ORBITA_BROWSER_CHANNEL = 'chrome'
npm.cmd run test:e2e
```

## Compilación y despliegue

```sh
npm run build
npm run preview
```

La compilación genera `dist/` y `npm run preview` permite comprobarla en local. Publica el contenido de `dist/` en Amplify Hosting. Si usas un ZIP, coloca `index.html` y [`customHttp.yml`](customHttp.yml) en la raíz del archivo y usa `/` como separador en las rutas internas.

### Activar el Top 10 online (requiere AWS)

Usa AWS CLI con una sesión activa y AWS SAM CLI. La plantilla [`backend/template.yaml`](backend/template.yaml) define API Gateway, Lambda y DynamoDB. Desde la raíz del repositorio, ejecuta lo siguiente.

```sh
sam build --template-file backend/template.yaml
sam deploy --guided --template-file .aws-sam/build/template.yaml
```

1. Selecciona la región asignada al proyecto de AWS. En `WebOrigins`, indica el origen de la web de Amplify sin barra final.
2. Usa la salida `LeaderboardApiUrl` como valor de `VITE_LEADERBOARD_API_URL` al compilar la web y como origen permitido en `connect-src` de `customHttp.yml`.
3. Publica el nuevo `dist/` en Amplify y abre **Top 10 online** para comprobar la conexión.

El navegador usa `GET /scores` para consultar las diez mejores marcas y `POST /scores` para enviar una. La API valida el formato y acepta los puntos enviados por el juego. El progreso de las partidas se guarda siempre en el navegador.
