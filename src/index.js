// ShipCheck backend entry point.
// Registers the resolver functions the UI Kit frontend invokes via @forge/bridge.
import Resolver from '@forge/resolver';
import { getShipScore, listEpicScores, createReleaseNotes } from './resolvers';

const resolver = new Resolver();

resolver.define('getShipScore', getShipScore);
resolver.define('listEpicScores', listEpicScores);
resolver.define('createReleaseNotes', createReleaseNotes);

export const handler = resolver.getDefinitions();
