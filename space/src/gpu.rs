use crate::scene::{BODY_BYTES, Scene};
use core::cell::Cell;
use js_sys::{JsNullable, Number};
use std::rc::Rc;
use wasm_bindgen::prelude::*;
use wasm_bindgen_futures::JsFuture;
use web_sys::*;

const COPY_DST: u32 = 0x08;
const VERTEX: u32 = 0x20;
const UNIFORM: u32 = 0x40;
const TEXTURE_BINDING: u32 = 0x04;
const RENDER_ATTACHMENT: u32 = 0x10;

const HDR: GpuTextureFormat = GpuTextureFormat::Rgba16float;
const SKY_SIZE: [u32; 2] = [2048, 1024];
const FLOAT_BYTES: u32 = 4;
const BLOOM_DOWNSCALE: u32 = 2;
/// f32 count of the `Frame` uniform struct in common.wgsl.
pub const UNIFORM_FLOATS: usize = 84;

const COMMON: &str = include_str!("shaders/common.wgsl");

#[derive(Clone, Copy, PartialEq)]
enum Blend {
    Replace,
    Add,
    Over,
}

struct Layer {
    pipe: GpuRenderPipeline,
    bind: GpuBindGroup,
    instances: Option<(GpuBuffer, u32)>,
}

impl Layer {
    fn draw(&self, pass: &GpuRenderPassEncoder) {
        pass.set_pipeline(&self.pipe);
        pass.set_bind_group(0, Some(&self.bind));
        match &self.instances {
            Some((buf, n)) => {
                pass.set_vertex_buffer(0, Some(buf));
                pass.draw_with_instance_count(4, *n);
            }
            None => pass.draw(3),
        }
    }
}

/// The resolution-dependent render targets: the HDR scene and two half-size bloom buffers.
struct Targets {
    size: (u32, u32),
    textures: [GpuTexture; 3],
    hdr: GpuTextureView,
    bloom: GpuTextureView,
    spare: GpuTextureView,
    bright_bind: GpuBindGroup,
    blur_x_bind: GpuBindGroup,
    blur_y_bind: GpuBindGroup,
    post_bind: GpuBindGroup,
}

struct Ctx {
    device: GpuDevice,
    queue: GpuQueue,
    uniform: GpuBuffer,
    sampler: GpuSampler,
}

pub struct Gpu {
    ctx: Ctx,
    context: GpuCanvasContext,
    sky: Layer,
    galaxies: Layer,
    stars: Layer,
    planets: Layer,
    bright_pipe: GpuRenderPipeline,
    blur_x_pipe: GpuRenderPipeline,
    blur_y_pipe: GpuRenderPipeline,
    post_pipe: GpuRenderPipeline,
    targets: Option<Targets>,
    lost: Rc<Cell<bool>>,
}

fn bytes(data: &[f32]) -> &[u8] {
    unsafe { core::slice::from_raw_parts(data.as_ptr().cast(), data.len() * FLOAT_BYTES as usize) }
}

fn size(w: u32, h: u32) -> [Number; 2] {
    [Number::from(w), Number::from(h)]
}

fn instance_layout(attrs: &[GpuVertexFormat]) -> GpuVertexBufferLayout {
    let mut offset = 0;
    let list: Vec<GpuVertexAttribute> = attrs
        .iter()
        .enumerate()
        .map(|(i, &f)| {
            let a = GpuVertexAttribute::new(f, offset, i as u32);
            offset += if f == GpuVertexFormat::Float32x3 {
                12
            } else {
                4
            };
            a
        })
        .collect();
    let layout = GpuVertexBufferLayout::new(offset, &list);
    layout.set_step_mode(GpuVertexStepMode::Instance);
    layout
}

impl Gpu {
    pub async fn new(canvas: &HtmlCanvasElement, scene: &Scene) -> Result<Gpu, JsValue> {
        let gpu = window().ok_or("no window")?.navigator().gpu();
        let opts = GpuRequestAdapterOptions::new();
        opts.set_power_preference(GpuPowerPreference::LowPower);
        let adapter: GpuAdapter = JsFuture::from(gpu.request_adapter_with_options(&opts))
            .await?
            .into_option()
            .ok_or("no WebGPU adapter")?;
        let device: GpuDevice = JsFuture::from(adapter.request_device()).await?;
        let lost = Rc::new(Cell::new(false));
        let flag = lost.clone();
        let on_lost =
            Closure::<dyn FnMut(GpuDeviceLostInfo)>::new(move |info: GpuDeviceLostInfo| {
                console::warn_2(&"WebGPU device lost:".into(), &info.message().into());
                flag.set(true);
            });
        let _ = device.lost().then(&on_lost);
        on_lost.forget();
        let on_error =
            Closure::<dyn FnMut(GpuUncapturedErrorEvent)>::new(|e: GpuUncapturedErrorEvent| {
                console::error_1(&e.error().message().into())
            });
        device.set_onuncapturederror(Some(on_error.as_ref().unchecked_ref()));
        on_error.forget();

        let context: GpuCanvasContext = canvas
            .get_context("webgpu")?
            .ok_or("no webgpu context")?
            .unchecked_into();
        let format = gpu.get_preferred_canvas_format();
        let config = GpuCanvasConfiguration::new(&device, format);
        config.set_alpha_mode(GpuCanvasAlphaMode::Opaque);
        context.configure(&config)?;

        let queue = device.queue();
        let uniform = device.create_buffer(&GpuBufferDescriptor::new(
            UNIFORM_FLOATS as u32 * FLOAT_BYTES,
            UNIFORM | COPY_DST,
        ))?;
        let sampler_desc = GpuSamplerDescriptor::new();
        sampler_desc.set_mag_filter(GpuFilterMode::Linear);
        sampler_desc.set_min_filter(GpuFilterMode::Linear);
        let sampler = device.create_sampler_with_descriptor(&sampler_desc);

        let ctx = Ctx {
            device,
            queue,
            uniform,
            sampler,
        };

        let sky_view = ctx.bake_sky()?;
        let sky_pipe = ctx.pipeline(include_str!("shaders/sky.wgsl"), None, HDR, Blend::Replace)?;
        let sky = Layer {
            bind: ctx.bind(&sky_pipe, &[&sky_view]),
            pipe: sky_pipe,
            instances: None,
        };

        use GpuVertexFormat::{Float32, Float32x3, Unorm8x4};
        let (data, n) = scene.galaxies();
        let galaxies = ctx.layer(
            include_str!("shaders/galaxy.wgsl"),
            &[
                Float32x3, Float32, Float32x3, Float32, Float32x3, Float32, Unorm8x4,
            ],
            Blend::Add,
            &data,
            n,
        )?;
        let (data, n) = scene.stars();
        let stars = ctx.layer(
            include_str!("shaders/stars.wgsl"),
            &[Float32x3, Float32, Float32, Unorm8x4],
            Blend::Add,
            &data,
            n,
        )?;
        let n = scene.body_count() as u32;
        let planets = ctx.layer(
            include_str!("shaders/planet.wgsl"),
            &[Float32x3, Float32, Float32x3, Float32, Unorm8x4, Unorm8x4],
            Blend::Over,
            &vec![0; n as usize * BODY_BYTES],
            n,
        )?;
        let bloom = include_str!("shaders/bloom.wgsl");
        let bright_pipe = ctx.pipeline_at(bloom, "bright", HDR)?;
        let blur_x_pipe = ctx.pipeline_at(bloom, "blur_x", HDR)?;
        let blur_y_pipe = ctx.pipeline_at(bloom, "blur_y", HDR)?;
        let post_pipe = ctx.pipeline_at(include_str!("shaders/post.wgsl"), "fs", format)?;
        Ok(Gpu {
            ctx,
            context,
            sky,
            galaxies,
            stars,
            planets,
            bright_pipe,
            blur_x_pipe,
            blur_y_pipe,
            post_pipe,
            targets: None,
            lost,
        })
    }

    pub fn is_lost(&self) -> bool {
        self.lost.get()
    }

    pub fn resize(&mut self, w: u32, h: u32) -> Result<(), JsValue> {
        if self.targets.as_ref().is_some_and(|t| t.size == (w, h)) {
            return Ok(());
        }
        if let Some(old) = self.targets.take() {
            old.textures.iter().for_each(GpuTexture::destroy);
        }
        let (bw, bh) = ((w / BLOOM_DOWNSCALE).max(1), (h / BLOOM_DOWNSCALE).max(1));
        let textures = [
            self.ctx.texture(HDR, w, h)?,
            self.ctx.texture(HDR, bw, bh)?,
            self.ctx.texture(HDR, bw, bh)?,
        ];
        let [hdr, bloom, spare] = [
            textures[0].create_view()?,
            textures[1].create_view()?,
            textures[2].create_view()?,
        ];
        self.targets = Some(Targets {
            size: (w, h),
            bright_bind: self.ctx.bind(&self.bright_pipe, &[&hdr]),
            blur_x_bind: self.ctx.bind(&self.blur_x_pipe, &[&bloom]),
            blur_y_bind: self.ctx.bind(&self.blur_y_pipe, &[&spare]),
            post_bind: self.ctx.bind(&self.post_pipe, &[&hdr, &bloom]),
            textures,
            hdr,
            bloom,
            spare,
        });
        Ok(())
    }

    pub fn render(&self, uniforms: &[f32], bodies: &[u8]) -> Result<(), JsValue> {
        let Some(targets) = &self.targets else {
            return Ok(());
        };
        self.ctx
            .queue
            .write_buffer_with_u32_and_u8_slice(&self.ctx.uniform, 0, bytes(uniforms))?;
        if let Some((buf, _)) = &self.planets.instances {
            self.ctx
                .queue
                .write_buffer_with_u32_and_u8_slice(buf, 0, bodies)?;
        }

        let encoder = self.ctx.device.create_command_encoder();
        let pass = Ctx::begin(&encoder, &targets.hdr)?;
        self.sky.draw(&pass);
        self.galaxies.draw(&pass);
        self.stars.draw(&pass);
        self.planets.draw(&pass);
        pass.end();

        let screen = self.context.get_current_texture()?.create_view()?;
        let passes = [
            (&self.bright_pipe, &targets.bright_bind, &targets.bloom),
            (&self.blur_x_pipe, &targets.blur_x_bind, &targets.spare),
            (&self.blur_y_pipe, &targets.blur_y_bind, &targets.bloom),
            (&self.post_pipe, &targets.post_bind, &screen),
        ];
        for (pipe, bind, out) in passes {
            let pass = Ctx::begin(&encoder, out)?;
            pass.set_pipeline(pipe);
            pass.set_bind_group(0, Some(bind));
            pass.draw(3);
            pass.end();
        }
        self.ctx.queue.submit(&[encoder.finish()]);
        Ok(())
    }
}

impl Ctx {
    fn pipeline(
        &self,
        src: &str,
        layout: Option<GpuVertexBufferLayout>,
        format: GpuTextureFormat,
        blend: Blend,
    ) -> Result<GpuRenderPipeline, JsValue> {
        self.pipeline_with(src, layout, format, blend, "fs")
    }

    fn pipeline_at(
        &self,
        src: &str,
        entry: &str,
        format: GpuTextureFormat,
    ) -> Result<GpuRenderPipeline, JsValue> {
        self.pipeline_with(src, None, format, Blend::Replace, entry)
    }

    fn pipeline_with(
        &self,
        src: &str,
        layout: Option<GpuVertexBufferLayout>,
        format: GpuTextureFormat,
        blend: Blend,
        entry: &str,
    ) -> Result<GpuRenderPipeline, JsValue> {
        let code = format!("{COMMON}\n{src}");
        let module = self
            .device
            .create_shader_module(&GpuShaderModuleDescriptor::new(&code));
        let quad = layout.is_some();
        let vertex = GpuVertexState::new(&module);
        vertex.set_entry_point("vs");
        if let Some(l) = layout {
            vertex.set_buffers(&[JsNullable::wrap(l)]);
        }
        let target = GpuColorTargetState::new(format);
        if blend != Blend::Replace {
            let c = GpuBlendComponent::new();
            c.set_src_factor(GpuBlendFactor::One);
            c.set_dst_factor(if blend == Blend::Add {
                GpuBlendFactor::One
            } else {
                GpuBlendFactor::OneMinusSrcAlpha
            });
            c.set_operation(GpuBlendOperation::Add);
            target.set_blend(&GpuBlendState::new(&c, &c));
        }
        let fragment = GpuFragmentState::new(&module, &[JsNullable::wrap(target)]);
        fragment.set_entry_point(entry);
        let prim = GpuPrimitiveState::new();
        prim.set_topology(if quad {
            GpuPrimitiveTopology::TriangleStrip
        } else {
            GpuPrimitiveTopology::TriangleList
        });
        let desc = GpuRenderPipelineDescriptor::new_with_gpu_auto_layout_mode(
            GpuAutoLayoutMode::Auto,
            &vertex,
        );
        desc.set_fragment(&fragment);
        desc.set_primitive(&prim);
        self.device.create_render_pipeline(&desc)
    }

    /// Binding 0 is the frame uniform. With textures: the first at 1, the sampler at 2,
    /// any further textures from 3 on.
    fn bind(&self, pipe: &GpuRenderPipeline, textures: &[&GpuTextureView]) -> GpuBindGroup {
        let mut entries = vec![GpuBindGroupEntry::new_with_gpu_buffer_binding(
            0,
            &GpuBufferBinding::new(&self.uniform),
        )];
        if let Some((first, rest)) = textures.split_first() {
            entries.push(GpuBindGroupEntry::new_with_gpu_texture_view(1, first));
            entries.push(GpuBindGroupEntry::new(2, &self.sampler));
            for (i, view) in rest.iter().enumerate() {
                entries.push(GpuBindGroupEntry::new_with_gpu_texture_view(
                    3 + i as u32,
                    view,
                ));
            }
        }
        self.device.create_bind_group(&GpuBindGroupDescriptor::new(
            &entries,
            &pipe.get_bind_group_layout(0),
        ))
    }

    fn layer(
        &self,
        src: &str,
        attrs: &[GpuVertexFormat],
        blend: Blend,
        data: &[u8],
        n: u32,
    ) -> Result<Layer, JsValue> {
        let pipe = self.pipeline(src, Some(instance_layout(attrs)), HDR, blend)?;
        let buf = self.device.create_buffer(&GpuBufferDescriptor::new(
            data.len() as u32,
            VERTEX | COPY_DST,
        ))?;
        self.queue
            .write_buffer_with_u32_and_u8_slice(&buf, 0, data)?;
        Ok(Layer {
            bind: self.bind(&pipe, &[]),
            pipe,
            instances: Some((buf, n)),
        })
    }

    fn texture(&self, format: GpuTextureFormat, w: u32, h: u32) -> Result<GpuTexture, JsValue> {
        let desc =
            GpuTextureDescriptor::new(format, &size(w, h), TEXTURE_BINDING | RENDER_ATTACHMENT);
        self.device.create_texture(&desc)
    }

    fn begin(
        encoder: &GpuCommandEncoder,
        view: &GpuTextureView,
    ) -> Result<GpuRenderPassEncoder, JsValue> {
        let att = GpuRenderPassColorAttachment::new_with_gpu_texture_view(
            GpuLoadOp::Clear,
            GpuStoreOp::Store,
            view,
        );
        encoder.begin_render_pass(&GpuRenderPassDescriptor::new(&[JsNullable::wrap(att)]))
    }

    fn bake_sky(&self) -> Result<GpuTextureView, JsValue> {
        let view = self.texture(HDR, SKY_SIZE[0], SKY_SIZE[1])?.create_view()?;
        let pipe = self.pipeline(include_str!("shaders/bake.wgsl"), None, HDR, Blend::Replace)?;
        let encoder = self.device.create_command_encoder();
        let pass = Self::begin(&encoder, &view)?;
        pass.set_pipeline(&pipe);
        pass.draw(3);
        pass.end();
        self.queue.submit(&[encoder.finish()]);
        Ok(view)
    }
}
