// Bundles the Obsidian-free parts of the plugin so plain Node can test them.
import esbuild from "esbuild";
for (const name of ["parse", "pick", "format", "search"]) {
	await esbuild.build({ entryPoints: [`src/${name}.ts`], bundle: true, format: "cjs", platform: "node", outfile: `test/build/${name}.cjs`, logLevel: "error" });
}
