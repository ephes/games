import world from '../../assets/levels/world.ldtk?raw';
import { readProject } from './ldtk.ts';

export const STAGES = readProject(world);
