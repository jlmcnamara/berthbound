// Shared presentation settings for the live page and build-time share card.
const CUP_DEFAULTS=Object.freeze({model:'ratings',homeEdge:10,sims:20000,seed:20261031});
function pct(p){ if(p===null||p===undefined) return '–'; if(p<=0) return '<0.1%'; if(p>=1) return '>99.9%'; if(p>0.9995) return '>99.9%'; if(p<0.0005) return '<0.1%'; if(p<0.1||p>0.9) return (p*100).toFixed(1)+'%'; return Math.round(p*100)+'%'; }
