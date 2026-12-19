const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const webDir = path.join(root, "www");

const filesToCopy = [
    "index.html",
    "admin",
    "css",
    "js",
];

function copyItem(source, destination) {
    fs.cpSync(source, destination, {
        recursive: true,
        force: true,
    });
}

if (fs.existsSync(webDir)) {
    fs.rmSync(webDir, {
        recursive: true,
        force: true,
    });
}

fs.mkdirSync(webDir, { recursive: true });

for (const item of filesToCopy) {
    const source = path.join(root, item);
    const destination = path.join(webDir, item);

    if (!fs.existsSync(source)) {
        throw new Error(`Required frontend item not found: ${item}`);
    }

    copyItem(source, destination);
}

// Animated mobile launch screen.
const mobileEntry = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="theme-color" content="#fff8fc">
    <title>GatherTogether</title>

    <style>
        * {
            box-sizing: border-box;
        }

        body {
            margin: 0;
            min-height: 100vh;
            min-height: 100dvh;
            display: grid;
            place-items: center;
            overflow: hidden;
            background: linear-gradient(145deg, #fff8fc, #f4efff);
            font-family: 'Trebuchet MS', sans-serif;
            color: #5940a3;
        }

        .splash {
            text-align: center;
            padding: 30px;
            animation: appear 0.7s ease-out both;
        }

        .rainbow {
            position: relative;
            width: 190px;
            height: 125px;
            margin: 0 auto 30px;
        }

        .arch {
            position: absolute;
            inset: 0;
            border-radius: 110px 110px 0 0;
            border-bottom: 0;
        }

        .outer { background: #f4a4cb; }
        .middle {
            inset: 15px 15px 0;
            background: #f7d979;
        }
        .inner {
            inset: 30px 30px 0;
            background: #83d8ce;
        }
        .center {
            position: absolute;
            inset: 45px 45px 0;
            display: grid;
            place-items: center;
            border-radius: 70px 70px 0 0;
            background: #eee8ff;
            font-size: 35px;
            animation: heartbeat 1.4s ease-in-out infinite;
        }

        .sparkle {
            position: absolute;
            color: #e6ad45;
            font-size: 25px;
            animation: twinkle 1.5s ease-in-out infinite alternate;
        }

        .sparkle.one { top: 0; left: -15px; }
        .sparkle.two {
            top: 25px;
            right: -20px;
            color: #e88bb6;
            animation-delay: 0.5s;
        }

        h1 {
            margin: 0 0 12px;
            font-size: 27px;
        }

        p {
            margin: 0;
            color: #88799e;
            font-size: 15px;
        }

        .dots {
            display: flex;
            justify-content: center;
            gap: 9px;
            margin-top: 24px;
        }

        .dots span {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: #a98aff;
            animation: bounce 0.8s ease-in-out infinite alternate;
        }

        .dots span:nth-child(2) {
            background: #54cfc0;
            animation-delay: 0.2s;
        }

        .dots span:nth-child(3) {
            background: #ff78b7;
            animation-delay: 0.4s;
        }

        @keyframes heartbeat {
            50% { transform: scale(1.16); }
        }

        @keyframes twinkle {
            from { opacity: 0.4; transform: scale(0.8) rotate(0deg); }
            to { opacity: 1; transform: scale(1.2) rotate(25deg); }
        }

        @keyframes bounce {
            to { transform: translateY(-9px); }
        }

        @keyframes appear {
            from { opacity: 0; transform: translateY(12px); }
            to { opacity: 1; transform: translateY(0); }
        }
    </style>
</head>

<body>
    <main class="splash">
        <div class="rainbow" aria-hidden="true">
            <span class="sparkle one">✦</span>
            <span class="sparkle two">✧</span>
            <div class="arch outer">
                <div class="arch middle">
                    <div class="arch inner">
                        <div class="center">♥</div>
                    </div>
                </div>
            </div>
        </div>

        <h1>GatherTogether</h1>
        <p>Gathering good things...</p>

        <div class="dots" aria-hidden="true">
            <span></span>
            <span></span>
            <span></span>
        </div>
    </main>

    <script>
        setTimeout(() => {
            window.location.replace("admin/index.html");
        }, 1200);
    </script>
</body>
</html>`;

fs.writeFileSync(
    path.join(webDir, "index.html"),
    mobileEntry
);

console.log("GatherTogether mobile web assets built successfully!");
