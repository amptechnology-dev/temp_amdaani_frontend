// Keep argument evaluation intact, including asynchronous work and side effects.
module.exports = ({types: t}) => ({
  visitor: {
    CallExpression(path) {
      const target = path.node.callee;
      if (!t.isMemberExpression(target) || target.computed ||
          !t.isIdentifier(target.object, {name: 'console'}) ||
          !['debug', 'log', 'info', 'warn', 'error', 'trace', 'table', 'dir'].includes(target.property.name) ||
          path.scope.hasBinding('console', true)) return;
      path.replaceWith(t.unaryExpression('void', t.arrayExpression(path.node.arguments)));
    },
  },
});
