/* Craft engine (core/craft/engine): outcome lists, legality, hand-worked plans, the objective, unknown
 * prices, weapon prices, solver against the simulator, scoring of cases. Synthetic weights and prices,
 * NO NETWORK. Run: npm run test:craft-engine */
import { loadCraftCatalog } from "../../core/tools/craftmoves/catalog";
import { runBuyCases } from "./engineCases/buyCases";
import { runCorpusCases } from "./engineCases/corpusCases";
import { runDocumentCases } from "./engineCases/documentCases";
import { runExtrasCases } from "./engineCases/extrasCases";
import { runFinishCases } from "./engineCases/finishCases";
import { runMeasuredCases } from "./engineCases/measuredCases";
import { runGoalCases } from "./engineCases/goalCases";
import { runGoalScoreCases } from "./engineCases/goalScoreCases";
import { runReadingCases } from "./engineCases/readingCases";
import { runHandCases } from "./engineCases/handCases";
import { runLegalityCases } from "./engineCases/legalityCases";
import { runObjectiveCases } from "./engineCases/objectiveCases";
import { runPlayerCases } from "./engineCases/playerCases";
import { runPreSaleCases } from "./engineCases/preSaleCases";
import { runRefusalCases } from "./engineCases/refusalCases";
import { runSaleCases } from "./engineCases/saleCases";
import { runSimulatorCases } from "./engineCases/simulatorCases";
import { runStepCases } from "./engineCases/stepCases";
import { runWeaponCases } from "./engineCases/weaponCases";

const cat = loadCraftCatalog();
runHandCases();
runObjectiveCases();
runRefusalCases(cat);
runCorpusCases(cat);
runWeaponCases(cat);
runSaleCases(cat);
runDocumentCases(cat);
runStepCases(cat);
runPreSaleCases(cat);
runBuyCases(cat);
runFinishCases();
runPlayerCases(cat);
const goals = runGoalCases(cat);
const extras = runExtrasCases(cat);
const measured = runMeasuredCases(cat);
runGoalScoreCases(cat);
runReadingCases(cat);
const legal = runLegalityCases(cat);
const simulated = runSimulatorCases(cat);
console.log(`ALL PASS — craft engine: hand-worked plans; objective; refusals; case scoring; weapon prices; goals ${goals}; extras ${extras}; measured worth ${measured}; every use legal and complete over ${legal}; simulator ${simulated}`);
