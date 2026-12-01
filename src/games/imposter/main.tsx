// Stylesheets in cascade order: this game's lobby.css has to come before
// the shared lobby styles, and game.css last. Importing them here (rather
// than <link>ing them in index.html) is what keeps that order in the build.
import "../../../public/normalize.css";
import "../../../public/styles.css";
import "./lobby.css";
import "../../../public/shared/lobby.css";
import "../../../public/shared/play.css";
import "./game.css";

import { mount } from "../../shared/mount";
import { App } from "./App";

mount(<App />);
