import { COLOR_GRADE_RANGES, type ColorGrade } from "./grade";
import { COLOR_GRADE_FRAGMENT_SHADER, COLOR_GRADE_VERTEX_SHADER } from "./shader";

type GL = WebGLRenderingContext | WebGL2RenderingContext;

export interface ColorGradeDrawOptions {
  /** Device pixels per CSS pixel, so on-screen effects keep their size. */
  pixelRatio: number;
  /** Seconds, for the animated effects. */
  time: number;
}

/** Grades what a WebGL context has drawn so far, in place. */
export interface ColorGradePass {
  /**
   * Copy the bound framebuffer and draw it back graded over the whole
   * viewport. Leaves the program, texture unit 0, array buffer, viewport and
   * the depth, stencil, blend, scissor and cull switches changed; a host that
   * relies on them restores them.
   */
  draw(grade: ColorGrade, options: ColorGradeDrawOptions): void;
  /** Free the GL resources. */
  dispose(): void;
}

/** The numeric settings, each a `u_<setting>` float uniform of the same name. */
const SETTINGS = Object.keys(COLOR_GRADE_RANGES) as (keyof typeof COLOR_GRADE_RANGES)[];
const UNIFORMS = [
  ...SETTINGS,
  "tint",
  "image",
  "texel",
  "aspect",
  "time",
  "pixelRatio",
] as const;
/** The smallest gamma the shader is given, so 1/gamma stays finite. */
const MIN_GAMMA = 0.05;

function compile(gl: GL, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error(
      `Color grade shader: ${gl.getShaderInfoLog(shader) ?? "compile failed"}`,
    );
  return shader;
}

/** A `#rrggbb` as 0–1 channels; white without a tint. */
function channels(hex: string | null): [number, number, number] {
  if (!hex) return [1, 1, 1];
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Build the grade's program and buffers in `gl`. Works with any WebGL
 *  context: a MapLibre custom layer, an OpenLayers WebGL layer, a canvas. */
export function createColorGradePass(gl: GL): ColorGradePass {
  const vertex = compile(gl, gl.VERTEX_SHADER, COLOR_GRADE_VERTEX_SHADER);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, COLOR_GRADE_FRAGMENT_SHADER);
  const program = gl.createProgram()!;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(
      `Color grade program: ${gl.getProgramInfoLog(program) ?? "link failed"}`,
    );
  const buffer = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const texture = gl.createTexture()!;
  const attribute = gl.getAttribLocation(program, "a_pos");
  const at = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, `u_${name}`)]),
  ) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  // The copy must not ask for channels the drawing buffer lacks.
  const format = gl.getContextAttributes()?.alpha === false ? gl.RGB : gl.RGBA;
  let width = 0;
  let height = 0;
  /** The grade the program's uniforms hold; a program keeps them between draws. */
  let uploaded: ColorGrade | null = null;

  function upload(grade: ColorGrade) {
    for (const key of SETTINGS) {
      const value =
        key === "gamma"
          ? Math.max(grade.gamma, MIN_GAMMA)
          : key === "tintAmount" && !grade.tint
            ? 0
            : grade[key];
      gl.uniform1f(at[key], value);
    }
    gl.uniform3fv(at.tint, channels(grade.tint));
    uploaded = grade;
  }

  return {
    draw(grade, { pixelRatio, time }) {
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const resized = w !== width || h !== height;
      // A host may leave its own vertex array bound; ours must not edit it.
      if ("bindVertexArray" in gl) gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (resized) {
        gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, format, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        width = w;
        height = h;
      }
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);

      gl.useProgram(program);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE);
      gl.colorMask(true, true, true, true);
      if (resized) {
        gl.uniform1i(at.image, 0);
        gl.uniform2f(at.texel, 1 / w, 1 / h);
        gl.uniform1f(at.aspect, w / h);
      }
      if (grade !== uploaded) upload(grade);
      gl.uniform1f(at.time, time % 1000);
      gl.uniform1f(at.pixelRatio, pixelRatio);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(attribute);
    },
    dispose() {
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
    },
  };
}
