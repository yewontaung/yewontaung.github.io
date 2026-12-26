// Shared helpers
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}

// Load a JSON file and render it; show a message if it fails
async function loadData(path, render, target) {
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error(res.status);
    render(await res.json());
  } catch (err) {
    console.error(path, err);
    target?.append(el('p', { className: 'note', textContent: `Could not load ${path}. Open the site through a local server.` }));
  }
}

const externalLink = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener' });
